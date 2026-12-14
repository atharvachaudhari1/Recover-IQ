create function riq_private.record_denied(target uuid, verb text) returns void
language plpgsql set search_path='' as $$
declare m public.memberships;
begin
  -- Record only an actor from the target tenant. A foreign target is never copied to another chain.
  select a.* into m from public.memberships a join public.cases c on c.org_id=a.org_id
    where c.id=target and a.user_id=auth.uid();
  if found then perform riq_private.audit(m.org_id,m.id,null,null,verb,'permission_denied'); end if;
end $$;

create function riq_private.lock_case_member(target uuid, subject uuid, roles text[]) returns uuid
language plpgsql set search_path='' as $$
declare actor uuid; kind text;
begin
  actor := riq_private.case_member(target,subject,roles);
  if actor is null then return null; end if;
  select role into kind from public.memberships m where m.id=actor and m.active
    and m.user_id=subject and m.role=any(roles) for share;
  if not found then return null; end if;
  if kind<>'agent' then
    perform 1 from public.membership_scopes s join public.loan_accounts a
      on (a.org_id,a.branch_id,a.portfolio_id)=(s.org_id,s.branch_id,s.portfolio_id)
      join public.cases c on (c.org_id,c.account_id)=(a.org_id,a.id)
      where c.id=target and s.membership_id=actor for share of s;
    if not found then return null; end if;
  end if;
  return riq_private.case_member(target,subject,roles);
end $$;

create function riq_private.rank_agents(target uuid,t timestamptz)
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
    where c.id=target and c.status='open' and r.lane='field' and f.hold_reason is null and f.pin is not null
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

create function public.allocation_candidates(p_case uuid)
returns table(agent_id uuid,alias text,ranking numeric,workload integer,capacity integer,reasons jsonb)
language plpgsql stable security definer set search_path='' as $$
begin
  if not riq_private.staff_case(p_case,array['l1','l2']) then
    raise exception 'Allocation permission denied' using errcode='42501';
  end if;
  return query select * from riq_private.rank_agents(p_case,statement_timestamp());
end $$;

create function public.assign_case(p_case uuid,p_version bigint,p_override uuid default null,p_reason text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  c public.cases;
  a public.loan_accounts;
  v public.policy_versions;
  actor uuid;
  chosen record;
  active_id uuid;
  effort int;
  decision text;
  t timestamptz;
  selected_agent uuid;
begin
  select * into c from public.cases where id=p_case;
  if not found or not riq_private.staff_case(p_case,array['l1','l2']) then
    perform riq_private.record_denied(p_case,'assignment');
    return jsonb_build_object('outcome','permission_denied');
  end if;
  perform riq_private.lock_org(c.org_id);
  select * into strict c from public.cases where id=p_case for update;
  t := clock_timestamp();
  actor := riq_private.lock_case_member(p_case,auth.uid(),array['l1','l2']);
  if actor is null then
    perform riq_private.record_denied(p_case,'assignment');
    return jsonb_build_object('outcome','permission_denied');
  end if;
  select * into a from public.loan_accounts where id=c.account_id;
  v := riq_private.effective_policy(a.org_id,a.branch_id,a.portfolio_id,t);
  if c.version is distinct from p_version then
    decision := 'stale_case';
  elsif p_override is not null and
      not coalesce((select role='l1' from public.memberships where id=actor),false) then
    decision := 'override_not_authorized';
  elsif p_override is not null and coalesce(length(trim(p_reason)),0) not between 5 and 240 then
    decision := 'override_reason_required';
  elsif p_override is null and p_reason is not null then
    decision := 'invalid_override';
  elsif v.id is null then
    decision := 'no_active_policy';
  else
    -- Keep the selected agent and grant stable across commit. All assignment writers
    -- share the tenant lock, so the ranking's workload cannot change mid-command.
    select * into chosen from riq_private.rank_agents(p_case,t) r
      where p_override is null or r.agent_id=p_override limit 1;
    if found then
      selected_agent := chosen.agent_id;
      perform 1 from public.memberships m join public.membership_scopes s
        on (s.org_id,s.membership_id)=(m.org_id,m.id)
        join public.agent_profiles g on (g.org_id,g.membership_id)=(m.org_id,m.id)
        where m.id=selected_agent and m.active and m.role='agent'
        and (s.branch_id,s.portfolio_id)=(a.branch_id,a.portfolio_id) for share of m,s,g;
      if found then
        select * into chosen from riq_private.rank_agents(p_case,t) r where r.agent_id=selected_agent;
      end if;
      if not found then
        decision := 'candidate_changed';
      else
        select agent_id into active_id from public.assignments where org_id=c.org_id and case_id=c.id and ended_at is null;
        select f.effort into effort from public.case_inputs f where case_id=c.id for share;
        if active_id=chosen.agent_id then
          decision := 'already_assigned';
        else
          update public.assignments set ended_at=t where org_id=c.org_id and case_id=c.id and ended_at is null;
          insert into public.assignments(org_id,case_id,agent_id,assigned_by,started_at,effort,reason,override_reason,decision)
            values(c.org_id,c.id,chosen.agent_id,actor,t,effort,case when p_override is null then 'recommended' else 'override' end,
              trim(p_reason),chosen.reasons);
          update public.cases set updated_at=t where id=c.id;
          decision := case when active_id is null then 'assigned' else 'reassigned' end;
        end if;
        update public.work_items set resolved_at=t where org_id=c.org_id and case_id=c.id
          and reason='no_qualified_agent' and resolved_at is null;
      end if;
    elsif p_override is not null then
      decision := 'override_candidate_ineligible';
    else
      decision := 'no_qualified_agent';
      insert into public.work_items(org_id,case_id,reason) values(c.org_id,c.id,decision) on conflict do nothing;
    end if;
  end if;
  perform riq_private.audit(c.org_id,actor,c.id,v.id,case when p_override is null then 'assignment' else 'assignment_override' end,decision);
  return jsonb_build_object('outcome',decision);
end $$;

revoke all on function riq_private.record_denied(uuid,text), riq_private.lock_case_member(uuid,uuid,text[]),
  riq_private.rank_agents(uuid,timestamptz) from public,anon,authenticated;
revoke all on function public.allocation_candidates(uuid), public.assign_case(uuid,bigint,uuid,text) from public,anon;
grant execute on function public.allocation_candidates(uuid), public.assign_case(uuid,bigint,uuid,text) to authenticated;
