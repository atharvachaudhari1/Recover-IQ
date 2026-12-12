create table public.strategy_runs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  branch_id uuid not null,
  portfolio_id uuid not null,
  actor_id uuid not null,
  policy_id uuid not null,
  seed integer not null,
  assumptions jsonb not null,
  snapshot jsonb not null,
  snapshot_hash text not null,
  results jsonb not null,
  created_at timestamptz not null default clock_timestamp(),
  mode text not null default 'simulation' check(mode='simulation'),
  foreign key(org_id,branch_id,portfolio_id,policy_id) references public.policy_versions(org_id,branch_id,portfolio_id,id),
  foreign key(org_id,actor_id) references public.memberships(org_id,id)
);
create index strategy_scope on public.strategy_runs(org_id,branch_id,portfolio_id,created_at desc);

create function riq_private.twin_assumptions(cfg jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare k text;
begin
  if jsonb_typeof(cfg) is distinct from 'object' or octet_length(cfg::text)>3000 then return false; end if;
  foreach k in array array['digital_success_pct','field_success_pct','recovery_pct',
    'digital_cost_minor','field_cost_minor','field_effort_capacity','days'] loop
    if jsonb_typeof(cfg->k) is distinct from 'number' or cfg->>k !~ '^[0-9]{1,9}$' then return false; end if;
  end loop;
  return (select count(*) from jsonb_object_keys(cfg))=7 and
    (cfg->>'digital_success_pct')::int between 0 and 100 and
    (cfg->>'field_success_pct')::int between 0 and 100 and
    (cfg->>'recovery_pct')::int between 0 and 100 and
    (cfg->>'days')::int between 1 and 30 and
    (cfg->>'field_effort_capacity')::int between 0 and 1000;
end $$;

create function riq_private.compare_twin(snapshot jsonb,cfg jsonb,seed integer) returns jsonb
language sql immutable set search_path='' as $$
  with items as (
    select e.* from jsonb_to_recordset(snapshot) as e(case_id uuid,score int,due bigint,
      lane text,digital boolean,field boolean,effort int)
  ), strategies as (
    select unnest(array['digital_first','field_first','rules_based']) as strategy
  ), choices as (
    select strategy,i.*,
      case when lane='manager_review' then 'review'
      when strategy='digital_first' and digital then 'digital'
      when strategy='field_first' and field then 'field'
      when strategy='rules_based' and lane='field' and field then 'field'
      when strategy='rules_based' and lane='digital' and digital then 'digital'
      when strategy='digital_first' and field then 'field'
      when strategy='field_first' and digital then 'digital'
      else 'review' end as choice
    from strategies cross join items i
  ), capacity as (
    select *,
      coalesce(sum(effort) filter(where choice='field') over(partition by strategy
        order by score desc nulls last,case_id rows between unbounded preceding and current row),0) as assigned_effort
    from choices
  ), feasible as (
    select *, case when choice='field' and assigned_effort>(cfg->>'field_effort_capacity')::int*(cfg->>'days')::int
      then 'capacity_review' else choice end as channel from capacity
  ), samples as (
    select strategy,trial,
      sum(case when channel in ('digital','field') and
        mod(abs(hashtextextended(case_id::text,seed::bigint+trial)::numeric),10000) <
          (cfg->>(channel||'_success_pct'))::int*100 then floor(due::numeric*(cfg->>'recovery_pct')::int/100)
        else 0 end) as recovered,
      sum(case when channel in ('digital','field') then (cfg->>(channel||'_cost_minor'))::int else 0 end) as cost,
      count(*) filter(where channel='field') as visits,
      coalesce(sum(effort) filter(where channel='field'),0) as field_effort,
      count(*) filter(where channel='digital') as digital_contacts,
      count(*) filter(where channel='review') as held_or_ineligible,
      count(*) filter(where channel='capacity_review') as capacity_review
    from feasible cross join generate_series(1,25) trial group by strategy,trial
  )
  select coalesce(jsonb_object_agg(strategy,jsonb_build_object(
    'estimated_recovered_minor',expected::text,'min_recovered_minor',lower_bound::text,'max_recovered_minor',upper_bound::text,
    'estimated_cost_minor',cost::text,'field_visits',visits,'field_effort',field_effort,
    'digital_contacts',digital_contacts,'held_or_ineligible',held_or_ineligible,'capacity_review',capacity_review,'trials',25)),'{}'::jsonb)
  from (select strategy,round(avg(recovered)) expected,min(recovered) lower_bound,max(recovered) upper_bound,
      max(cost) cost,max(visits) visits,max(field_effort) field_effort,max(digital_contacts) digital_contacts,
      max(held_or_ineligible) held_or_ineligible,max(capacity_review) capacity_review
    from samples group by strategy) by_strategy;
$$;

create function public.run_strategy_simulation(p_org uuid,p_branch uuid,p_portfolio uuid,p_seed integer,p_assumptions jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  actor uuid; policy public.policy_versions; cohort jsonb; output uuid; now_at timestamptz;
begin
  perform riq_private.lock_org(p_org);
  if not riq_private.staff_scope(p_org,p_branch,p_portfolio,array['l1']) then
    raise exception 'Strategy permission denied' using errcode='42501';
  end if;
  select id into strict actor from public.memberships where org_id=p_org and user_id=auth.uid() and active and role='l1' for share;
  perform 1 from public.membership_scopes where org_id=p_org and membership_id=actor and branch_id=p_branch
    and portfolio_id=p_portfolio for share;
  if not found then raise exception 'Scope revoked' using errcode='42501'; end if;
  if p_seed is null or riq_private.twin_assumptions(p_assumptions) is distinct from true then
    raise exception 'Invalid simulation assumptions' using errcode='22023';
  end if;
  now_at := clock_timestamp();
  policy := riq_private.effective_policy(p_org,p_branch,p_portfolio,now_at);
  if policy.id is null then raise exception 'An active policy is required' using errcode='22023'; end if;
  select coalesce(jsonb_agg(to_jsonb(i) order by i.case_id),'[]'::jsonb) into cohort
  from (
    select candidate.id as case_id,candidate.score,candidate.due,
      coalesce(candidate.lane,'manager_review') as lane,coalesce(candidate.effort,1) as effort,
      candidate.borrower_priority=1 and exists(
        select from jsonb_each_text(policy.config->'templates') k
        cross join lateral riq_private.evaluate_contact(candidate.id,actor,k.key,'repayment_reminder',k.value,
          candidate.version,now_at) gate
        where k.key in ('sms','email','whatsapp') and gate.decision='ALLOW') as digital,
      candidate.borrower_priority=1 and exists(select from riq_private.evaluate_contact(candidate.id,actor,'visit','repayment_reminder',
        policy.config->'templates'->>'visit',candidate.version,now_at) gate
        where gate.decision='ALLOW' and policy.config->'templates' ? 'visit')
        and exists(select from riq_private.rank_agents(candidate.id,now_at)) as field
    from (
      select c.id,c.version,a.opening_due_minor-c.confirmed_net_minor due,r.score,r.lane,f.effort,a.dpd,
        row_number() over(partition by a.borrower_id order by r.score desc nulls last,a.dpd desc,c.id) as borrower_priority
      from public.cases c join public.loan_accounts a on (a.org_id,a.id)=(c.org_id,c.account_id)
      left join public.case_inputs f on f.case_id=c.id
      left join lateral(select s.score,s.lane from public.risk_scores s where
        (s.org_id,s.case_id,s.policy_id,s.source_version)=(c.org_id,c.id,policy.id,a.source_version)
        order by s.scored_at desc,s.id limit 1) r on true
      where (a.org_id,a.branch_id,a.portfolio_id)=(p_org,p_branch,p_portfolio) and c.status='open'
      order by r.score desc nulls last,a.dpd desc,c.id limit 500
    ) candidate
  ) i;
  insert into public.strategy_runs(org_id,branch_id,portfolio_id,actor_id,policy_id,seed,assumptions,snapshot,snapshot_hash,results)
    values(p_org,p_branch,p_portfolio,actor,policy.id,p_seed,p_assumptions,cohort,
      encode(sha256(convert_to(cohort::text,'UTF8')),'hex'),riq_private.compare_twin(cohort,p_assumptions,p_seed))
    returning id into output;
  return output;
end $$;

create function public.replay_strategy_simulation(p_run uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare s public.strategy_runs;
begin
  select * into s from public.strategy_runs where id=p_run;
  if not found or not riq_private.staff_scope(s.org_id,s.branch_id,s.portfolio_id,array['l1']) then
    raise exception 'Strategy permission denied' using errcode='42501';
  end if;
  return riq_private.compare_twin(s.snapshot,s.assumptions,s.seed);
end $$;

alter table public.strategy_runs enable row level security;
revoke all on public.strategy_runs from public,anon,authenticated;
grant select(id,org_id,branch_id,portfolio_id,policy_id,seed,assumptions,snapshot_hash,results,created_at,mode)
  on public.strategy_runs to authenticated;
create policy scoped_runs on public.strategy_runs for select using(riq_private.staff_scope(org_id,branch_id,portfolio_id,array['l1']));
revoke all on function riq_private.twin_assumptions(jsonb),riq_private.compare_twin(jsonb,jsonb,integer) from public,anon,authenticated;
revoke all on function public.run_strategy_simulation(uuid,uuid,uuid,integer,jsonb),public.replay_strategy_simulation(uuid) from public,anon;
grant execute on function public.run_strategy_simulation(uuid,uuid,uuid,integer,jsonb),public.replay_strategy_simulation(uuid) to authenticated;
