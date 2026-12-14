-- Combine authoritative workflow holds with separately recorded lender holds.
create function riq_private.case_hold(target uuid) returns text
language sql stable set search_path='' as $$
 select coalesce(
   (select hold_reason from public.case_inputs where case_id=target),
   (select 'dispute' from public.disputes where case_id=target and state='open' limit 1),
   (select 'hardship' from public.hardship_requests where case_id=target and state='pending' limit 1));
$$;
revoke all on function riq_private.case_hold(uuid) from public,anon,authenticated;

create or replace function riq_private.score_case(target uuid) returns void
language plpgsql set search_path='' as $$
declare
  c public.cases;
  a public.loan_accounts;
  f public.case_inputs;
  p public.policy_versions;
  cfg jsonb;
  raw jsonb;
  factors jsonb := '{}'::jsonb;
  weight numeric;
  neutral numeric;
  normalized numeric;
  total numeric := 0;
  denominator numeric := 0;
  k text;
  score_value integer;
  band text;
  lane text;
  count_flag boolean;
  amount_flag boolean;
  default_flag boolean;
  why text;
  digest text;
  inserted uuid;
  t timestamptz := clock_timestamp();
begin
  select * into c from public.cases where id=target;
  if not found or c.status<>'open' then return; end if;
  perform riq_private.lock_org(c.org_id);
  select * into c from public.cases where id=target;
  select * into strict a from public.loan_accounts where id=c.account_id;
  select * into f from public.case_inputs where case_id=c.id;
  p := riq_private.effective_policy(a.org_id,a.branch_id,a.portfolio_id,t);
  if p.id is null then return; end if;
  cfg := p.config;
  if f.measured_at is not null and (f.measured_at>t or f.measured_at<=t-make_interval(days=>(cfg->>'evidence_days')::int)) then
    f.missed_emi_count := null; f.missed_emi_minor := null; f.repayment_gap := null;
    f.failed_promises := null; f.verified_behavior := null;
  end if;
  if exists(select from public.payment_postings where org_id=c.org_id and case_id=c.id) then
    f.repayment_gap := (a.opening_due_minor-c.confirmed_net_minor)::numeric/a.opening_due_minor;
  end if;
  if exists(select from public.promises where org_id=c.org_id and case_id=c.id) then
    select count(*) filter(where state='broken') into f.failed_promises from public.promises
      where org_id=c.org_id and case_id=c.id;
  end if;
  raw := jsonb_build_object('dpd',a.dpd,'missed_emi_count',f.missed_emi_count,
    'eligible_overdue_minor',a.opening_due_minor-c.confirmed_net_minor,'repayment_gap',f.repayment_gap,
    'failed_promises',f.failed_promises,'verified_behavior',f.verified_behavior);
  digest := encode(sha256(convert_to(jsonb_build_array(a.source_version,raw,f.missed_emi_minor,riq_private.case_hold(c.id))::text,'UTF8')),'hex');
  neutral := (cfg->>'neutral')::numeric;
  select sum((cfg->'weights'->>key)::numeric) into denominator from unnest(riq_private.algo_keys()) as key;
  foreach k in array riq_private.algo_keys() loop
    weight := (cfg->'weights'->>k)::numeric;
    normalized := coalesce(case when raw->>k is not null then least(1,(raw->>k)::numeric/(cfg->'maxima'->>k)::numeric) end,neutral);
    total := total + weight*normalized;
    factors := factors || jsonb_build_object(k,jsonb_build_object('value',raw->k,'normalized',normalized,
      'weight',weight,'points',round(100*weight*normalized/denominator,4),
      'delta',round(100*weight*(normalized-neutral)/denominator,4),
      'evidence',case when raw->>k is null then 'missing_or_stale' else 'available' end));
  end loop;
  score_value := round(100*total/denominator);
  band := case when score_value>=(cfg->>'high')::int then 'high'
               when score_value>=(cfg->>'medium')::int then 'medium' else 'low' end;
  lane := case when a.dpd<=0 or riq_private.case_hold(c.id) is not null then 'manager_review'
               when band='high' then 'field' when band='low' then 'digital' else 'manager_review' end;
  count_flag := f.missed_emi_count >= (cfg->>'default_count')::int;
  amount_flag := f.missed_emi_minor >= (cfg->>'default_amount')::bigint;
  default_flag := case cfg->>'default_mode' when 'count' then count_flag when 'amount' then amount_flag
    when 'both' then count_flag and amount_flag else count_flag or amount_flag end;
  why := concat(cfg->>'default_mode','_',case when default_flag is null then 'insufficient_evidence'
    when default_flag then 'threshold_met' else 'below_threshold' end);
  insert into public.risk_scores(org_id,case_id,policy_id,case_version,source_version,input_hash,score,band,lane,defaulted,default_reason,factors)
    values(c.org_id,c.id,p.id,c.version,a.source_version,digest,score_value,band,lane,default_flag,why,factors)
    on conflict do nothing returning id into inserted;
  if inserted is not null then
    perform riq_private.audit(c.org_id,null,c.id,p.id,'risk_calculated',band);
    perform riq_private.audit(c.org_id,null,c.id,p.id,'default_classified',why);
  end if;
end $$;

create or replace function riq_private.rank_agents(target uuid,t timestamptz)
returns table(agent_id uuid, alias text, ranking numeric, workload integer, capacity integer, reasons jsonb)
language sql stable set search_path='' as $$
  with facts as (
    select a.org_id,a.branch_id,a.portfolio_id,a.dpd,f.pin,f.language,f.required_skills,f.effort,
      f.location_cell,f.location_valid_until,r.score,p.config
    from public.cases c join public.loan_accounts a on (a.org_id,a.id)=(c.org_id,c.account_id)
    join public.case_inputs f on (f.org_id,f.case_id)=(c.org_id,c.id)
    cross join lateral riq_private.effective_policy(a.org_id,a.branch_id,a.portfolio_id,t) p
    join lateral (select s.score,s.lane from public.risk_scores s
      where (s.org_id,s.case_id,s.policy_id,s.source_version)=(c.org_id,c.id,p.id,a.source_version)
      order by s.scored_at desc,s.id limit 1) r on true
    where c.id=target and c.status='open' and r.lane='field' and riq_private.case_hold(c.id) is null and f.pin is not null
      and f.measured_at<=t and f.measured_at>t-make_interval(days=>(p.config->>'evidence_days')::int)
  ), candidates as (
    select m.id, g.display_alias, g.max_effort, g.max_effort-load.used as free,
      load.used,g.location_cell is not null and g.location_valid_until>t and
        f.location_cell is not null and f.location_valid_until>t as has_location,
      g.location_cell=f.location_cell as near,
      g.performance is not null and g.performance_sample>0 and g.performance_valid_until>t as has_performance,
      g.performance,g.performance_sample,f.config,
      1-(g.min_dpd+g.max_dpd-2*f.dpd)::numeric /
        nullif(2*(g.max_dpd-g.min_dpd)::numeric,0) as relative_fit,
      f.effort
    from facts f join public.membership_scopes s
      on (s.org_id,s.branch_id,s.portfolio_id)=(f.org_id,f.branch_id,f.portfolio_id)
    join public.memberships m on (m.org_id,m.id)=(s.org_id,s.membership_id)
    join public.agent_profiles g on (g.org_id,g.membership_id)=(m.org_id,m.id)
    cross join lateral (select coalesce(sum(x.effort),0)::int as used from public.assignments x
      where (x.org_id,x.agent_id)=(m.org_id,m.id) and x.ended_at is null and x.case_id<>target) load
    where m.active and m.role='agent' and f.pin=any(g.pins)
      and (f.language is null or f.language=any(g.languages)) and f.required_skills<@g.skills
      and t>=g.available_from and t<g.available_until
      and f.dpd between g.min_dpd and g.max_dpd and f.score<=g.max_risk
      and g.max_effort-load.used>=f.effort
  ), factors as (
    select *,
      case when has_location then case when near then 1 else 0 end else 0.5 end as proximity,
      1-least(1,abs(coalesce(relative_fit,1)-1)*2) as fit,
      case when has_performance then
        (performance*performance_sample+0.5*(config->>'performance_prior')::int)/
        (performance_sample::numeric+(config->>'performance_prior')::int)
      else 0.5 end as adjusted_performance,
      free::numeric/max_effort as capacity_fraction
    from candidates
  ), ranked as (
    select id,display_alias,used,max_effort,free,
      (proximity*(config->'allocation_weights'->>'proximity')::numeric
      +fit*(config->'allocation_weights'->>'fit')::numeric
      +adjusted_performance*(config->'allocation_weights'->>'performance')::numeric
      +capacity_fraction*(config->'allocation_weights'->>'capacity')::numeric) as rank,
      jsonb_build_object('pin_covered',true,'shift_active',true,'requirements_matched',true,
        'location',case when has_location then 'authorized_coarse_cell' else 'missing_neutral' end,
        'performance',case when has_performance then 'verified_shrunk_to_neutral' else 'missing_neutral' end,
        'proximity_factor',proximity,'fit_factor',fit,'performance_factor',adjusted_performance,
        'capacity_factor',capacity_fraction,'available_effort',free,'required_effort',effort) as evidence
    from factors
  )
  select id,display_alias,rank,used,max_effort,evidence from ranked order by rank desc,free desc,id;
$$;

create or replace function riq_private.evaluate_contact(target uuid, actor uuid, channel_key text, purpose_key text,
    template_key text, expected_version bigint, t timestamptz, ignore_action uuid default null)
returns table(decision text, reason text, policy_id uuid, reservation_minutes integer)
language plpgsql set search_path='' as $$
declare
  c public.cases;
  account public.loan_accounts;
  v public.policy_versions;
  subject uuid;
  cfg jsonb;
  cutoff timestamptz;
  total integer;
  per_channel integer;
begin
  select * into strict c from public.cases where id=target;
  select * into strict account from public.loan_accounts where id=c.account_id;
  v := riq_private.effective_policy(account.org_id,account.branch_id,account.portfolio_id,t);
  policy_id := v.id;
  cfg := v.config;
  select user_id into subject from public.memberships where org_id=c.org_id and id=actor;
  decision := 'DENY';
  if actor is null or actor is distinct from riq_private.lock_case_member(target,subject,array['l1','l2','agent']) then
    reason := 'permission_denied';
  elsif c.version is distinct from expected_version then reason := 'stale_case';
  elsif c.status<>'open' then reason := 'case_inactive';
  elsif policy_id is null then reason := 'no_active_policy';
  elsif riq_private.case_hold(c.id) is not null then
    decision := 'REVIEW'; reason := 'active_hold';
  elsif purpose_key is distinct from 'repayment_reminder'
    or cfg->'templates'->>channel_key is distinct from template_key then reason := 'template_or_purpose_denied';
  else
    perform 1 from public.contact_preferences cp where
      (cp.org_id,cp.borrower_id,cp.channel,cp.purpose)=(c.org_id,account.borrower_id,channel_key,purpose_key)
       and cp.permitted and cp.recorded_at<=t and cp.expires_at>t for share;
    if not found then reason := 'contact_permission_missing';
    elsif riq_private.in_contact_window(cfg,t) is distinct from true then reason := 'outside_contact_window';
    else
      cutoff := t-make_interval(mins=>(cfg->>'window_minutes')::int);
      select count(*), count(*) filter(where r.channel=channel_key) into total,per_channel
      from public.recovery_actions r join public.cases other on (other.org_id,other.id)=(r.org_id,r.case_id)
      join public.loan_accounts loan on (loan.org_id,loan.id)=(other.org_id,other.account_id)
      join public.outbox_jobs j on (j.org_id,j.action_id)=(r.org_id,r.id)
      where r.org_id=c.org_id and loan.borrower_id=account.borrower_id and r.id is distinct from ignore_action
        and ((j.state='pending' and r.reserved_until>t) or (j.state='simulated' and r.dispatched_at>cutoff));
      if total>=(cfg->>'global_cap')::int then reason := 'cross_channel_limit';
      elsif per_channel>=(cfg->>'channel_cap')::int then reason := 'channel_limit';
      else
        decision := 'ALLOW'; reason := 'capacity_reserved';
        reservation_minutes := (cfg->>'reservation_minutes')::int;
      end if;
    end if;
  end if;
  return next;
end $$;
create function riq_private.refresh_support_hold() returns trigger
language plpgsql set search_path='' as $$
begin
  update public.cases set updated_at=clock_timestamp() where id=new.case_id;
  perform riq_private.score_case(new.case_id);
  return null;
end $$;
create trigger support_hold after insert or update of state on public.hardship_requests
for each row execute function riq_private.refresh_support_hold();
revoke all on function riq_private.refresh_support_hold() from public,anon,authenticated;
