create function riq_private.algo_keys() returns text[] language sql immutable set search_path='' as $$
 select array['dpd','missed_emi_count','eligible_overdue_minor','repayment_gap','failed_promises','verified_behavior'];
$$;
create function riq_private.valid_config(cfg jsonb) returns boolean
language plpgsql stable set search_path='' as $$
declare
  k text;
  n numeric;
begin
  if jsonb_typeof(cfg) is distinct from 'object' or octet_length(cfg::text)>12000 then return false; end if;
  if not cfg ?& array['weights','maxima','neutral','medium','high','default_mode','default_count','default_amount',
      'evidence_days','timezone','start_minute','end_minute','window_minutes','channel_cap','global_cap','reservation_minutes','templates',
      'allocation_weights','performance_prior'] then return false; end if;
  if (select count(*) from jsonb_object_keys(cfg))<>19 then return false; end if;
  foreach k in array riq_private.algo_keys() loop
    if jsonb_typeof(cfg->'weights'->k) is distinct from 'number'
      or jsonb_typeof(cfg->'maxima'->k) is distinct from 'number'
      or (cfg->'weights'->>k)::numeric not between 0 and 1000
      or (cfg->'maxima'->>k)::numeric not between 0.000001 and 999999999999999 then return false; end if;
  end loop;
  if (select sum((cfg->'weights'->>key)::numeric) from unnest(riq_private.algo_keys()) as key)=0 then return false; end if;
  if jsonb_typeof(cfg->'neutral') is distinct from 'number' or (cfg->>'neutral')::numeric not between 0 and 1 then return false; end if;
  foreach k in array array['medium','high','default_count','default_amount','evidence_days','start_minute','end_minute',
    'window_minutes','channel_cap','global_cap','reservation_minutes','performance_prior'] loop
    if jsonb_typeof(cfg->k) is distinct from 'number' or cfg->>k !~ '^[0-9]{1,15}$' then return false; end if;
  end loop;
  if (cfg->>'medium')::numeric<1 or (cfg->>'high')::numeric>100
    or (cfg->>'medium')::numeric>=(cfg->>'high')::numeric
    or cfg->>'default_mode' not in ('count','amount','either','both') or cfg->>'default_mode' is null
    or (cfg->>'default_count')::numeric not between 1 and 10000 or (cfg->>'default_amount')::numeric<1
    or (cfg->>'evidence_days')::numeric not between 1 and 365
    or (cfg->>'start_minute')::numeric>1439 or (cfg->>'end_minute')::numeric not between 1 and 1440
    or (cfg->>'start_minute')::numeric>=(cfg->>'end_minute')::numeric
    or (cfg->>'channel_cap')::numeric not between 1 and 100 or (cfg->>'global_cap')::numeric not between 1 and 100
    or (cfg->>'window_minutes')::numeric not between 1 and 10080
    or (cfg->>'reservation_minutes')::numeric not between 1 and 60
    or (cfg->>'performance_prior')::numeric not between 1 and 1000
    or not exists(select from pg_catalog.pg_timezone_names where name=cfg->>'timezone')
    or jsonb_typeof(cfg->'templates') is distinct from 'object' then return false; end if;
  if exists(select from jsonb_each(cfg->'templates') as kv where
      key not in ('sms','whatsapp','email','call','visit') or jsonb_typeof(value)<>'string'
      or value #>> '{}' !~ '^demo-v[1-9][0-9]{0,5}$') then return false; end if;
  foreach k in array array['proximity','fit','performance','capacity'] loop
    if jsonb_typeof(cfg->'allocation_weights'->k) is distinct from 'number' then return false; end if;
    n := (cfg->'allocation_weights'->>k)::numeric;
    if n not between 0 and 1000 then return false; end if;
  end loop;
  return (select sum((cfg->'allocation_weights'->>key)::numeric)
    from unnest(array['proximity','fit','performance','capacity']) as key)>0;
end $$;

create function riq_private.effective_policy(o uuid,b uuid,p uuid,t timestamptz)
returns public.policy_versions language sql stable set search_path='' as $$
  select v from public.policy_versions v
  where (org_id,branch_id,portfolio_id)=(o,b,p) and state='active' and activated_at<=t and expires_at>t;
$$;

create function riq_private.score_case(target uuid) returns void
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
  raw := jsonb_build_object('dpd',a.dpd,'missed_emi_count',f.missed_emi_count,
    'eligible_overdue_minor',a.opening_due_minor,'repayment_gap',f.repayment_gap,
    'failed_promises',f.failed_promises,'verified_behavior',f.verified_behavior);
  digest := encode(sha256(convert_to(jsonb_build_array(a.source_version,raw,f.missed_emi_minor,f.hold_reason)::text,'UTF8')),'hex');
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
  lane := case when a.dpd<=0 or f.hold_reason is not null then 'manager_review'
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

create function riq_private.refresh_score() returns trigger
language plpgsql set search_path='' as $$
begin
  if tg_table_name='loan_accounts' then
    update public.cases set updated_at=clock_timestamp() where account_id=new.id;
    perform riq_private.score_case(c.id) from public.cases c where c.account_id=new.id;
  elsif tg_table_name='case_inputs' then
    update public.cases set updated_at=clock_timestamp() where id=coalesce(new.case_id,old.case_id);
    perform riq_private.score_case(coalesce(new.case_id,old.case_id));
  else
    perform riq_private.score_case(new.id);
  end if;
  return null;
end $$;
create trigger risk_case after insert on public.cases for each row execute function riq_private.refresh_score();
create trigger risk_source after update of dpd,source_version on public.loan_accounts for each row execute function riq_private.refresh_score();
create trigger risk_evidence after insert or update or delete on public.case_inputs for each row execute function riq_private.refresh_score();

create function public.propose_policy(p_org uuid,p_branch uuid,p_portfolio uuid,p_config jsonb,p_expires timestamptz)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid; base uuid; proposal uuid;
begin
  perform riq_private.lock_org(p_org);
  if not riq_private.staff_scope(p_org,p_branch,p_portfolio,array['l1']) then
    raise exception 'Policy permission denied' using errcode='42501';
  end if;
  select id into strict actor from public.memberships where org_id=p_org and user_id=auth.uid() and active and role='l1' for share;
  perform 1 from public.membership_scopes where membership_id=actor and branch_id=p_branch and portfolio_id=p_portfolio for share;
  if not found then raise exception 'Scope revoked' using errcode='42501'; end if;
  if riq_private.valid_config(p_config) is distinct from true or p_expires is null
     or p_expires<=clock_timestamp() or p_expires>clock_timestamp()+interval '365 days' then
    raise exception 'Invalid synthetic policy configuration or expiration' using errcode='22023';
  end if;
  select id into base from public.policy_versions where (org_id,branch_id,portfolio_id)=(p_org,p_branch,p_portfolio) and state='active';
  insert into public.policy_versions(org_id,branch_id,portfolio_id,base_id,proposed_by,config,expires_at)
    values(p_org,p_branch,p_portfolio,base,actor,p_config,p_expires) returning id into proposal;
  perform riq_private.audit(p_org,actor,null,proposal,'policy_proposed','proposed');
  return proposal;
end $$;

create function public.approve_policy(p_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v public.policy_versions; actor uuid; current_version uuid; result text;
begin
  select * into v from public.policy_versions where id=p_id;
  if not found or not riq_private.staff_scope(v.org_id,v.branch_id,v.portfolio_id,array['l1']) then
    raise exception 'Policy permission denied' using errcode='42501';
  end if;
  perform riq_private.lock_org(v.org_id);
  select * into strict v from public.policy_versions where id=p_id;
  select id into strict actor from public.memberships where org_id=v.org_id and user_id=auth.uid() and active and role='l1' for share;
  perform 1 from public.membership_scopes where membership_id=actor and branch_id=v.branch_id and portfolio_id=v.portfolio_id for share;
  if not found then raise exception 'Scope revoked' using errcode='42501'; end if;
  select id into current_version from public.policy_versions
    where (org_id,branch_id,portfolio_id)=(v.org_id,v.branch_id,v.portfolio_id) and state='active';
  result := case when actor=v.proposed_by then 'self_approval'
     when v.state<>'proposed' or v.base_id is distinct from current_version then 'stale_proposal'
     when v.expires_at<=clock_timestamp() then 'expired_proposal' else 'activated' end;
  if result='activated' then
    update public.policy_versions set state='superseded' where id=current_version;
    update public.policy_versions set state='active',approved_by=actor,activated_at=clock_timestamp() where id=p_id;
  end if;
  perform riq_private.audit(v.org_id,actor,null,p_id,'policy_approval',result);
  if result='activated' then
    perform riq_private.score_case(c.id) from public.cases c join public.loan_accounts a on (a.org_id,a.id)=(c.org_id,c.account_id)
      where (a.org_id,a.branch_id,a.portfolio_id)=(v.org_id,v.branch_id,v.portfolio_id);
  end if;
  return jsonb_build_object('outcome',result);
end $$;

-- Invoker joins preserve per-role RLS. These helpers expose only whether a score's
-- policy is currently effective, and only for cases the caller may score-read.
create function riq_private.active_score(target uuid, v uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select riq_private.staff_case(target,array['l1','l2','executive','agent'])
  and exists(select from public.policy_versions p where p.id=v and p.state='active'
    and p.activated_at<=statement_timestamp() and p.expires_at>statement_timestamp());
$$;
create view public.ranked_cases with (security_invoker=true) as
select d.*, c.version as case_version, r.id as assessment_id,r.policy_id,r.score,r.band,r.lane,r.defaulted,r.scored_at
from public.case_directory d join public.cases c on (c.org_id,c.id)=(d.org_id,d.id)
left join lateral (
  select s.id,s.policy_id,s.score,s.band,s.lane,s.defaulted,s.scored_at from public.risk_scores s
  where (s.org_id,s.case_id,s.source_version)=(d.org_id,d.id,d.source_version)
  and riq_private.active_score(d.id,s.policy_id)
  order by s.scored_at desc,s.id limit 1
) r on true
where riq_private.staff_case(d.id,array['l1','l2','executive','agent']);

revoke all on public.ranked_cases from public,anon,authenticated;
grant select on public.ranked_cases to authenticated;
revoke all on function riq_private.algo_keys(),riq_private.valid_config(jsonb),
  riq_private.effective_policy(uuid,uuid,uuid,timestamptz),riq_private.score_case(uuid),riq_private.refresh_score(),
  riq_private.active_score(uuid,uuid) from public,anon,authenticated;
grant execute on function riq_private.active_score(uuid,uuid) to authenticated;
revoke all on function public.propose_policy(uuid,uuid,uuid,jsonb,timestamptz), public.approve_policy(uuid) from public,anon;
grant execute on function public.propose_policy(uuid,uuid,uuid,jsonb,timestamptz), public.approve_policy(uuid) to authenticated;
