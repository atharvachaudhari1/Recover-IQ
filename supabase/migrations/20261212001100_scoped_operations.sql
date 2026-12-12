create table public.cost_entries (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  case_id uuid not null,
  actor_id uuid not null,
  operation_id uuid not null,
  category text not null check(category in ('field_travel','staff_time','administration')),
  amount_minor bigint not null check(amount_minor between 1 and 999999999999999),
  currency text not null default 'INR' check(currency='INR'),
  mode text not null default 'local_simulation' check(mode='local_simulation'),
  recorded_at timestamptz not null default clock_timestamp(),
  unique(org_id,actor_id,operation_id),
  foreign key(org_id,case_id) references public.cases(org_id,id),
  foreign key(org_id,actor_id) references public.memberships(org_id,id)
);
create index cost_case on public.cost_entries(org_id,case_id,recorded_at);
alter table public.cost_entries enable row level security;
revoke all on public.cost_entries from public,anon,authenticated;
grant select on public.cost_entries to authenticated;
create policy cost_reads on public.cost_entries for select using(riq_private.staff_case(case_id,array['l1','l2','executive']));

create function public.record_sandbox_cost(p_case uuid,p_operation uuid,p_category text,p_amount bigint) returns jsonb
language plpgsql security definer set search_path='' as $$
declare c public.cases; m uuid; previous public.cost_entries; new_id uuid;
begin
  select * into c from public.cases where id=p_case;
  if not found or not riq_private.staff_case(p_case,array['l1','l2']) then return '{"outcome":"permission_denied"}'::jsonb; end if;
  perform riq_private.lock_org(c.org_id);
  m := riq_private.lock_case_member(c.id,auth.uid(),array['l1','l2']);
  if m is null then return '{"outcome":"permission_denied"}'::jsonb; end if;
  if p_operation is null or p_amount is null or p_amount not between 1 and 999999999999999
    or coalesce(p_category,'') not in ('field_travel','staff_time','administration') then return '{"outcome":"invalid_cost"}'::jsonb; end if;
  select * into previous from public.cost_entries where org_id=c.org_id and actor_id=m and operation_id=p_operation;
  if found then
    if (previous.case_id,previous.category,previous.amount_minor) is distinct from (p_case,p_category,p_amount) then
      return '{"outcome":"operation_conflict"}'::jsonb;
    end if;
    return jsonb_build_object('outcome','recorded','id',previous.id,'replay',true);
  end if;
  insert into public.cost_entries(org_id,case_id,actor_id,operation_id,category,amount_minor)
  values(c.org_id,c.id,m,p_operation,p_category,p_amount) returning id into new_id;
  perform riq_private.audit(c.org_id,m,c.id,null,'sandbox_cost','recorded');
  return jsonb_build_object('outcome','recorded','id',new_id,'replay',false);
end $$;

create function public.operations_summary(p_org uuid,p_branch uuid default null,p_portfolio uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare summary jsonb;
begin
  if not exists(select from public.memberships m join public.membership_scopes s
      on (m.org_id,m.id)=(s.org_id,s.membership_id)
      where m.org_id=p_org and m.user_id=auth.uid() and m.active and m.role in ('l1','l2','executive')
        and (p_branch is null or s.branch_id=p_branch) and (p_portfolio is null or s.portfolio_id=p_portfolio)) then
    raise exception 'Reporting permission denied' using errcode='42501';
  end if;
  with cohort as (
    select c.id,c.status,c.confirmed_net_minor,a.opening_due_minor,a.dpd from public.cases c
      join public.loan_accounts a on (a.org_id,a.id)=(c.org_id,c.account_id)
      where c.org_id=p_org and (p_branch is null or a.branch_id=p_branch) and (p_portfolio is null or a.portfolio_id=p_portfolio)
        and riq_private.staff_scope(a.org_id,a.branch_id,a.portfolio_id,array['l1','l2','executive'])
  ), totals as (
    select count(*) as cases,count(*) filter(where status='paid') as paid,
      count(*) filter(where status='open' and dpd<30) as dpd_under30,
      count(*) filter(where status='open' and dpd between 30 and 59) as dpd_30_59,
      count(*) filter(where status='open' and dpd between 60 and 89) as dpd_60_89,
      count(*) filter(where status='open' and dpd>=90) as dpd_90_plus,
      coalesce(sum(opening_due_minor),0) as opening,
      coalesce(sum(confirmed_net_minor),0) as collected
    from cohort
  ), costs as (
    select sum(k.amount_minor) as amount,count(*) as entries from public.cost_entries k join cohort c on c.id=k.case_id
      where k.org_id=p_org
  ), field as (
    select count(*) filter(where k.kind='visit') as visits,count(*) filter(where k.kind='call') as calls,
      count(*) filter(where k.kind='note') as notes,max(k.accepted_at) as latest from public.activities k
      join cohort c on c.id=k.case_id where k.org_id=p_org
  )
  select jsonb_build_object('mode','local_simulation','currency','INR','as_of',statement_timestamp(),
    'cases',t.cases,'paid_cases',t.paid,'opening_minor',t.opening::text,'collected_minor',t.collected::text,
    'outstanding_minor',(t.opening-t.collected)::text,'collection_pct',round(100*t.collected/nullif(t.opening,0),2),
    'ageing',jsonb_build_object('under30',t.dpd_under30,'dpd30to59',t.dpd_30_59,'dpd60to89',t.dpd_60_89,'atLeast90',t.dpd_90_plus),
    'cost_minor',c.amount::text,'cost_entries',c.entries,'cost_per_recovered_minor',round(c.amount/nullif(t.paid,0),2),
    'visits',f.visits,'calls',f.calls,'notes',f.notes,'latest_field_at',f.latest)
    into summary from totals t cross join costs c cross join field f;
  return summary;
end $$;

create function public.field_performance(p_org uuid)
returns table(agent_id uuid,alias text,rank bigint,visits bigint,calls bigint,notes bigint,active_assignments bigint)
language plpgsql stable security definer set search_path='' as $$
declare caller public.memberships;
begin
  select * into caller from public.memberships where org_id=p_org and user_id=auth.uid() and active;
  if caller.id is null or caller.role not in ('executive','l1','l2','agent') then
    raise exception 'Performance permission denied' using errcode='42501';
  end if;
  return query
  with eligible_cases as (
    select c.id from public.cases c join public.loan_accounts a on (a.org_id,a.id)=(c.org_id,c.account_id)
    where c.org_id=p_org and (
      caller.role='agent' or riq_private.staff_scope(a.org_id,a.branch_id,a.portfolio_id,array['executive','l1','l2']))
  ), events as (
    select x.actor_id,count(*) filter(where x.kind='visit') as v,count(*) filter(where x.kind='call') as c,
      count(*) filter(where x.kind='note') as n
    from public.activities x join eligible_cases e on e.id=x.case_id where x.org_id=p_org
      and (caller.role<>'agent' or x.actor_id=caller.id) group by x.actor_id
  ), workload as (
    select y.agent_id,count(*) as outstanding from public.assignments y join eligible_cases e on e.id=y.case_id
      where y.org_id=p_org and y.ended_at is null and (caller.role<>'agent' or y.agent_id=caller.id) group by y.agent_id
  ), agents as (
    select m.id,g.display_alias,coalesce(x.v,0) as v,coalesce(x.c,0) as c,coalesce(x.n,0) as n,
      coalesce(w.outstanding,0) as outstanding
    from public.memberships m join public.agent_profiles g on (g.org_id,g.membership_id)=(m.org_id,m.id)
    left join events x on x.actor_id=m.id left join workload w on w.agent_id=m.id
    where m.org_id=p_org and m.active and m.role='agent'
      and ((caller.role='agent' and m.id=caller.id) or x.actor_id is not null or w.agent_id is not null)
  )
  select m.id,m.display_alias,
    case when caller.role='agent' or m.v+m.c+m.n=0 then null
      else dense_rank() over(order by m.v+m.c+m.n desc) end,
    m.v,m.c,m.n,m.outstanding from agents m order by m.v+m.c+m.n desc,m.id;
end $$;

create table public.case_updates (
  org_id uuid not null references public.organizations(id),
  case_id uuid primary key,
  revision bigint not null default 1,
  foreign key(org_id,case_id) references public.cases(org_id,id)
);
insert into public.case_updates(org_id,case_id) select org_id,id from public.cases;
alter table public.case_updates enable row level security;
revoke all on public.case_updates from public,anon,authenticated;
grant select on public.case_updates to authenticated;
create policy update_reads on public.case_updates for select using(riq_private.visible_case(case_id));
alter publication supabase_realtime add table public.case_updates;

create function riq_private.signal_case_change() returns trigger
language plpgsql set search_path='' as $$
declare target uuid;
begin
  if tg_table_name='cases' then target := new.id; else target := new.case_id; end if;
  insert into public.case_updates(org_id,case_id) values(new.org_id,target)
    on conflict(case_id) do update set revision=public.case_updates.revision+1;
  return null;
end $$;
create trigger signal_case after insert or update on public.cases for each row execute function riq_private.signal_case_change();
create trigger signal_field after insert on public.activities for each row execute function riq_private.signal_case_change();
create trigger signal_promise after insert or update on public.promises for each row execute function riq_private.signal_case_change();
create trigger signal_dispute after insert or update on public.disputes for each row execute function riq_private.signal_case_change();
create trigger signal_action after insert or update on public.recovery_actions for each row execute function riq_private.signal_case_change();
create trigger signal_risk after insert on public.risk_scores for each row execute function riq_private.signal_case_change();
create trigger signal_cost after insert on public.cost_entries for each row execute function riq_private.signal_case_change();

revoke all on function riq_private.signal_case_change() from public,anon,authenticated;
revoke all on function public.record_sandbox_cost(uuid,uuid,text,bigint),
  public.operations_summary(uuid,uuid,uuid), public.field_performance(uuid) from public,anon;
grant execute on function public.record_sandbox_cost(uuid,uuid,text,bigint),
  public.operations_summary(uuid,uuid,uuid), public.field_performance(uuid) to authenticated;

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
create function riq_private.promise_score_change() returns trigger
language plpgsql set search_path='' as $$
begin
  perform riq_private.score_case(new.case_id);
  return null;
end $$;
create trigger refresh_promise_risk after insert or update of state on public.promises
for each row execute function riq_private.promise_score_change();
revoke all on function riq_private.promise_score_change() from public,anon,authenticated;

create function riq_private.check_promise_due_balance() returns trigger
language plpgsql set search_path='' as $$
declare due bigint;
begin
  select a.opening_due_minor-c.confirmed_net_minor into strict due from public.cases c
    join public.loan_accounts a on (a.org_id,a.id)=(c.org_id,c.account_id) where c.id=new.case_id;
  if new.amount_minor>due then raise exception 'Promise exceeds the remaining balance' using errcode='22023'; end if;
  return new;
end $$;
create trigger promise_due_balance before insert on public.promises
for each row execute function riq_private.check_promise_due_balance();
revoke all on function riq_private.check_promise_due_balance() from public,anon,authenticated;
