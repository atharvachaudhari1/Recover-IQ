-- All writes in this phase use the same tenant transaction lock as import_cases.
create table public.policy_versions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  branch_id uuid not null,
  portfolio_id uuid not null,
  base_id uuid,
  proposed_by uuid not null,
  approved_by uuid,
  config jsonb not null,
  state text not null default 'proposed' check (state in ('proposed','active','superseded')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  activated_at timestamptz,
  unique(org_id,id),
  unique(org_id,branch_id,portfolio_id,id),
  foreign key(org_id,branch_id) references public.branches(org_id,id),
  foreign key(org_id,portfolio_id) references public.portfolios(org_id,id),
  foreign key(org_id,branch_id,portfolio_id,base_id) references public.policy_versions(org_id,branch_id,portfolio_id,id),
  foreign key(org_id,proposed_by) references public.memberships(org_id,id),
  foreign key(org_id,approved_by) references public.memberships(org_id,id),
  check(approved_by is distinct from proposed_by),
  check(expires_at > created_at),
  check((state='proposed') = (approved_by is null)),
  check((state='proposed') = (activated_at is null))
);
create unique index policy_active on public.policy_versions(org_id,branch_id,portfolio_id) where state='active';

create table public.audit_heads (
  org_id uuid primary key references public.organizations(id),
  seq bigint not null default 0,
  hash text not null default repeat('0',64)
);
create table public.audit_events (
  org_id uuid not null references public.organizations(id),
  seq bigint not null check(seq>0),
  case_id uuid,
  actor_id uuid,
  policy_id uuid,
  action text not null,
  outcome text not null,
  occurred_at timestamptz not null,
  prev_hash text not null,
  hash text not null,
  primary key(org_id,seq),
  foreign key(org_id,case_id) references public.cases(org_id,id),
  foreign key(org_id,actor_id) references public.memberships(org_id,id),
  foreign key(org_id,policy_id) references public.policy_versions(org_id,id)
);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  case_id uuid not null,
  agent_id uuid not null,
  assigned_by uuid,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  effort integer not null check(effort between 1 and 100),
  reason text not null check(reason in ('phase4','seed','recommended','override')),
  override_reason text,
  decision jsonb not null default '{}',
  foreign key(org_id,case_id) references public.cases(org_id,id),
  foreign key(org_id,agent_id) references public.memberships(org_id,id),
  foreign key(org_id,assigned_by) references public.memberships(org_id,id),
  check(ended_at is null or ended_at>=started_at),
  check((reason='override') = (override_reason is not null))
);
create unique index assignment_open on public.assignments(org_id,case_id) where ended_at is null;
create index assignment_load on public.assignments(org_id,agent_id) where ended_at is null;

insert into public.assignments(org_id,case_id,agent_id,started_at,effort,reason)
select org_id,id,assigned_member_id,updated_at,1,'phase4'
from public.cases where assigned_member_id is not null;

create or replace function riq_private.visible_case(target uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(
    select from public.cases c
    join public.loan_accounts a on (a.org_id,a.id)=(c.org_id,c.account_id)
    join public.borrowers b on (b.org_id,b.id)=(c.org_id,a.borrower_id)
    join public.memberships m on m.org_id=c.org_id and m.user_id=auth.uid() and m.active
    where c.id=target and (
      riq_private.staff_scope(c.org_id,a.branch_id,a.portfolio_id,array['executive','l1','l2'])
      or (m.role='borrower' and m.id=b.portal_member_id)
      or (m.role='agent' and exists(
        select from public.assignments s where (s.org_id,s.case_id,s.agent_id)=(c.org_id,c.id,m.id)
          and s.ended_at is null))));
$$;
alter table public.cases drop column assigned_member_id;

-- Lender-verified facts and eligibility requirements, entered only by trusted provisioning.
create table public.case_inputs (
  org_id uuid not null references public.organizations(id),
  case_id uuid primary key,
  measured_at timestamptz not null default now(),
  missed_emi_count integer check(missed_emi_count between 0 and 10000),
  missed_emi_minor bigint check(missed_emi_minor between 0 and 999999999999999),
  repayment_gap numeric check(repayment_gap between 0 and 1),
  failed_promises integer check(failed_promises between 0 and 10000),
  verified_behavior numeric check(verified_behavior between 0 and 1),
  pin text check(pin ~ '^[0-9]{6}$'),
  language text,
  required_skills text[] not null default '{}',
  effort integer not null default 1 check(effort between 1 and 100),
  hold_reason text check(hold_reason in ('dispute','hardship','review')),
  location_cell text,
  location_valid_until timestamptz,
  foreign key(org_id,case_id) references public.cases(org_id,id),
  check((location_cell is null)=(location_valid_until is null))
);
alter table public.agent_profiles
  add column pins text[] not null default '{}',
  add column languages text[] not null default '{}',
  add column skills text[] not null default '{}',
  add column available_from timestamptz,
  add column available_until timestamptz,
  add column max_effort integer not null default 1 check(max_effort between 1 and 1000),
  add column min_dpd integer not null default 0 check(min_dpd>=0),
  add column max_dpd integer not null default 99999 check(max_dpd>=min_dpd),
  add column max_risk integer not null default 100 check(max_risk between 0 and 100),
  add column location_cell text,
  add column location_valid_until timestamptz,
  add column performance numeric check(performance between 0 and 1),
  add column performance_sample integer not null default 0 check(performance_sample>=0),
  add column performance_valid_until timestamptz,
  add check((available_from is null and available_until is null) or available_until>available_from),
  add check((location_cell is null)=(location_valid_until is null));

create table public.risk_scores (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  case_id uuid not null,
  policy_id uuid not null,
  case_version bigint not null,
  source_version bigint not null,
  input_hash text not null,
  score integer not null check(score between 0 and 100),
  band text not null check(band in ('low','medium','high')),
  lane text not null check(lane in ('digital','manager_review','field')),
  defaulted boolean,
  default_reason text not null,
  factors jsonb not null,
  scored_at timestamptz not null default clock_timestamp(),
  unique(org_id,case_id,policy_id,case_version,input_hash),
  foreign key(org_id,case_id) references public.cases(org_id,id),
  foreign key(org_id,policy_id) references public.policy_versions(org_id,id)
);
create index risk_case_latest on public.risk_scores(org_id,case_id,scored_at desc,id);

create table public.work_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  case_id uuid not null,
  reason text not null check(reason in ('no_qualified_agent','contact_review')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  foreign key(org_id,case_id) references public.cases(org_id,id)
);
create unique index work_open on public.work_items(org_id,case_id,reason) where resolved_at is null;

do $$
declare name text;
begin
  foreach name in array array['policy_versions','audit_heads','audit_events','assignments','case_inputs','risk_scores','work_items'] loop
    execute format('alter table public.%I enable row level security',name);
    execute format('revoke all on public.%I from public, anon, authenticated',name);
  end loop;
end $$;

create function riq_private.lock_org(p_org uuid) returns void
language sql set search_path='' as $$
  select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_org::text,0));
$$;

create function riq_private.case_member(p_case uuid, p_subject uuid, p_roles text[]) returns uuid
language sql stable security definer set search_path='' as $$
  select m.id from public.memberships m
  join public.cases c on c.org_id=m.org_id
  join public.loan_accounts a on (a.org_id,a.id)=(c.org_id,c.account_id)
  where c.id=p_case and m.user_id=p_subject and m.active and m.role=any(p_roles)
  and (
    (m.role='agent' and exists(select from public.assignments x
      where (x.org_id,x.case_id,x.agent_id)=(c.org_id,c.id,m.id) and ended_at is null))
    or (m.role in ('executive','l1','l2') and exists(select from public.membership_scopes s
      where (s.org_id,s.membership_id,s.branch_id,s.portfolio_id)=(a.org_id,m.id,a.branch_id,a.portfolio_id))));
$$;

create function riq_private.event_hash(e public.audit_events) returns text
language sql immutable set search_path='' as $$
  select encode(sha256(convert_to(jsonb_build_array('riq-audit-v1',e.org_id,e.seq,e.prev_hash,
    to_char(e.occurred_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    e.actor_id,e.case_id,e.policy_id,e.action,e.outcome)::text,'UTF8')),'hex');
$$;

create function riq_private.audit(
  o uuid, actor uuid, target uuid, policy uuid, verb text, result text
) returns void language plpgsql set search_path='' as $$
declare
  head public.audit_heads;
  event public.audit_events;
begin
  insert into public.audit_heads(org_id) values(o) on conflict do nothing;
  select * into strict head from public.audit_heads where org_id=o for update;
  event := (o,head.seq+1,target,actor,policy,verb,result,clock_timestamp(),head.hash,null);
  event.hash := riq_private.event_hash(event);
  insert into public.audit_events select (event).*;
  update public.audit_heads set seq=event.seq,hash=event.hash where org_id=o;
end $$;

create function riq_private.verify_chain(p_org uuid) returns jsonb
language sql stable set search_path='' as $$
  with chain as (
    select seq,hash,prev_hash,riq_private.event_hash(e) as computed,
      row_number() over(order by seq) as expected_seq,
      lag(hash,1,repeat('0',64)) over(order by seq) as expected_previous
    from public.audit_events e where e.org_id=p_org
  ), stats as (
    select count(*) as events, min(seq) filter(where seq<>expected_seq or
      prev_hash<>expected_previous or hash<>computed) as bad_sequence from chain
  )
  select jsonb_build_object('mode','local','events',events,'first_invalid_sequence',bad_sequence,
    'valid',bad_sequence is null and coalesce(h.seq,0)=events and
      coalesce(h.hash,repeat('0',64))=coalesce((select hash from chain order by seq desc limit 1),repeat('0',64)))
  from stats left join public.audit_heads h on h.org_id=p_org;
$$;

-- Organization-wide integrity summary contains no event data. Event records use exact staff scope.
create function public.verify_audit(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select from public.memberships m join public.membership_scopes s on s.membership_id=m.id
      where m.org_id=p_org and m.user_id=auth.uid() and m.active and m.role='l1') then
    raise exception 'Audit permission denied' using errcode='42501';
  end if;
  return riq_private.verify_chain(p_org);
end $$;

create function riq_private.visible_event(o uuid, target uuid, policy uuid, actor uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select riq_private.case_member(target,auth.uid(),array['l1']) is not null
    or exists(select from public.policy_versions p where p.org_id=o and p.id=policy
      and riq_private.staff_scope(p.org_id,p.branch_id,p.portfolio_id,array['l1']))
    or exists(select from public.memberships m where m.id=actor and m.org_id=o
      and m.user_id=auth.uid() and m.active and m.role='l1');
$$;

revoke execute on all functions in schema riq_private from public,anon,authenticated;
grant execute on function riq_private.staff_scope(uuid,uuid,uuid,text[]),
  riq_private.visible_case(uuid),riq_private.case_member(uuid,uuid,text[]),
  riq_private.visible_event(uuid,uuid,uuid,uuid) to authenticated;
-- A caller must not be able to probe the access of another authenticated subject.
revoke execute on function riq_private.case_member(uuid,uuid,text[]) from authenticated;
create function riq_private.staff_case(target uuid, roles text[]) returns boolean
language sql stable security definer set search_path='' as $$
  select riq_private.case_member(target,auth.uid(),roles) is not null;
$$;
revoke all on function riq_private.staff_case(uuid,text[]) from public,anon;
grant execute on function riq_private.staff_case(uuid,text[]) to authenticated;
revoke all on function public.verify_audit(uuid) from public,anon;
grant execute on function public.verify_audit(uuid) to authenticated;

grant select on public.policy_versions,public.risk_scores,public.assignments,public.audit_events,public.work_items to authenticated;
create policy policy_reads on public.policy_versions for select
using(riq_private.staff_scope(org_id,branch_id,portfolio_id,array['l1','l2','executive']));
create policy score_reads on public.risk_scores for select
using(riq_private.staff_case(case_id,array['l1','l2','executive','agent']));
create policy assignment_reads on public.assignments for select using(riq_private.staff_case(case_id,array['l1','l2','executive']));
create policy audit_reads on public.audit_events for select using(riq_private.visible_event(org_id,case_id,policy_id,actor_id));
create policy work_reads on public.work_items for select using(riq_private.staff_case(case_id,array['l1','l2']));
