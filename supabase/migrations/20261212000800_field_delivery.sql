alter table public.assignments add unique(org_id,case_id,agent_id,id);
alter table public.contact_preferences drop constraint contact_preferences_purpose_check;
alter table public.contact_preferences add check(purpose='repayment_reminder' or
  (channel='visit' and purpose='field_location_evidence'));
create table public.field_leases (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  case_id uuid not null,
  actor_id uuid not null,
  assignment_id uuid not null,
  case_version bigint not null,
  issued_at timestamptz not null,
  expires_at timestamptz not null,
  foreign key(org_id,case_id) references public.cases(org_id,id),
  foreign key(org_id,actor_id) references public.memberships(org_id,id),
  foreign key(org_id,case_id,actor_id,assignment_id) references public.assignments(org_id,case_id,agent_id,id),
  check(expires_at>issued_at)
);
create index field_lease_case on public.field_leases(case_id,actor_id,expires_at);
create table public.activities (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  case_id uuid not null,
  actor_id uuid not null,
  kind text not null check(kind in ('call','visit','note')),
  language text not null check(language in ('en','hi','mr','other')),
  original_words text not null check(char_length(original_words) between 1 and 2000),
  observed_at timestamptz not null,
  accepted_at timestamptz not null default clock_timestamp(),
  latitude_cell numeric(5,2),
  longitude_cell numeric(5,2),
  accuracy_m integer,
  foreign key(org_id,case_id) references public.cases(org_id,id),
  foreign key(org_id,actor_id) references public.memberships(org_id,id),
  check((latitude_cell is null)=(longitude_cell is null) and (latitude_cell is null)=(accuracy_m is null)),
  check(latitude_cell between -90 and 90 and longitude_cell between -180 and 180 and accuracy_m between 1 and 10000)
);
create index activities_case_time on public.activities(org_id,case_id,accepted_at desc);

create table public.delivery_receipts (
  org_id uuid not null references public.organizations(id),
  actor_id uuid not null,
  operation_id uuid not null,
  request_hash text not null,
  result jsonb not null,
  created_at timestamptz not null default clock_timestamp(),
  foreign key(org_id,actor_id) references public.memberships(org_id,id),
  primary key(org_id,actor_id,operation_id)
);

create or replace function riq_private.portal_member(target uuid, subject uuid) returns uuid
language sql stable set search_path='' as $$
  select m.id from public.cases c
  join public.loan_accounts a on (a.org_id,a.id)=(c.org_id,c.account_id)
  join public.borrowers b on (b.org_id,b.id)=(a.org_id,a.borrower_id)
  join public.memberships m on (m.org_id,m.id)=(b.org_id,b.portal_member_id)
  where c.id=target and m.user_id=subject and m.role='borrower' and m.active;
$$;
create function riq_private.delivery_member(target uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select riq_private.case_member(target,auth.uid(),array['l1','l2','agent']) is not null
    or riq_private.portal_member(target,auth.uid()) is not null;
$$;
create function riq_private.lock_delivery_member(target uuid) returns uuid
language plpgsql set search_path='' as $$
declare actor uuid;
begin
  actor := riq_private.lock_case_member(target,auth.uid(),array['l1','l2','agent']);
  if actor is not null then return actor; end if;
  actor := riq_private.portal_member(target,auth.uid());
  if actor is null then return null; end if;
  perform 1 from public.memberships where id=actor and active and role='borrower' and user_id=auth.uid() for share;
  if not found then return null; end if;
  return riq_private.portal_member(target,auth.uid());
end $$;

create function public.issue_field_lease(p_case uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  c public.cases;
  actor uuid;
  lease public.field_leases;
  now_at timestamptz;
  assignment uuid;
begin
  select * into c from public.cases where id=p_case;
  if not found or not riq_private.staff_case(c.id,array['agent']) then
    raise exception 'Field access denied' using errcode='42501';
  end if;
  perform riq_private.lock_org(c.org_id);
  select * into strict c from public.cases where id=p_case;
  actor := riq_private.lock_case_member(c.id,auth.uid(),array['agent']);
  if actor is null or c.status<>'open' then raise exception 'Field access denied' using errcode='42501'; end if;
  select id into strict assignment from public.assignments where org_id=c.org_id and case_id=c.id and agent_id=actor and ended_at is null;
  now_at := clock_timestamp();
  select * into lease from public.field_leases where org_id=c.org_id and case_id=c.id and actor_id=actor
    and assignment_id=assignment and case_version=c.version and expires_at>now_at+interval '30 minutes'
    order by issued_at desc limit 1;
  if lease.id is null then
    insert into public.field_leases(org_id,case_id,actor_id,assignment_id,case_version,issued_at,expires_at)
      values(c.org_id,c.id,actor,assignment,c.version,now_at,now_at+interval '8 hours') returning * into lease;
  end if;
  return jsonb_build_object('id',lease.id,'case_id',lease.case_id,'issued_at',lease.issued_at,'expires_at',lease.expires_at,
    'case_version',lease.case_version);
end $$;

create function public.submit_field_activity(p_case uuid,p_lease uuid,p_operation uuid,p_kind text,p_language text,
  p_words text,p_observed_at timestamptz,p_latitude numeric default null,p_longitude numeric default null,
  p_accuracy integer default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  c public.cases;
  actor uuid;
  lease public.field_leases;
  replay public.delivery_receipts;
  digest text;
  latest_activity uuid;
  answer jsonb;
  now_at timestamptz;
begin
  select * into c from public.cases where id=p_case;
  if not found or not riq_private.staff_case(c.id,array['agent']) then
    perform riq_private.record_denied(p_case,'field_activity');
    return jsonb_build_object('outcome','permission_denied');
  end if;
  perform riq_private.lock_org(c.org_id);
  select * into strict c from public.cases where id=p_case;
  actor := riq_private.lock_case_member(p_case,auth.uid(),array['agent']);
  if actor is null or c.status<>'open' then return jsonb_build_object('outcome','permission_denied'); end if;
  if p_operation is null or p_lease is null or p_observed_at is null or
      p_kind is null or p_kind not in ('note','visit','call') or
      p_language is null or p_language not in ('en','hi','mr','other') or
      coalesce(char_length(trim(p_words)),0) not between 1 and 2000 then
    return jsonb_build_object('outcome','invalid_activity');
  end if;
  if num_nonnulls(p_latitude,p_longitude,p_accuracy)>0 and
     (p_kind<>'visit' or num_nonnulls(p_latitude,p_longitude,p_accuracy)<>3
        or p_latitude not between -90 and 90 or p_longitude not between -180 and 180
        or p_accuracy not between 1 and 10000) then
    return jsonb_build_object('outcome','invalid_location');
  end if;
  digest := encode(sha256(convert_to(jsonb_build_array('field-v1',p_case,p_lease,p_kind,p_language,p_words,
     extract(epoch from p_observed_at),p_latitude,p_longitude,p_accuracy)::text,'UTF8')),'hex');
  select * into replay from public.delivery_receipts where (org_id,actor_id,operation_id)=(c.org_id,actor,p_operation);
  if found then
    return case when replay.request_hash=digest then replay.result || '{"replay":true}'::jsonb
      else '{"outcome":"operation_conflict"}'::jsonb end;
  end if;
  now_at := clock_timestamp();
  select * into lease from public.field_leases where id=p_lease and (org_id,case_id,actor_id)=(c.org_id,c.id,actor);
  if lease.id is null or lease.expires_at<=now_at then return jsonb_build_object('outcome','expired_lease'); end if;
  if not exists(select from public.assignments where id=lease.assignment_id and ended_at is null)
      or lease.case_version<>c.version then return jsonb_build_object('outcome','stale_case'); end if;
  if p_observed_at<lease.issued_at-interval '2 minutes' or p_observed_at>=lease.expires_at or
     p_observed_at>now_at+interval '2 minutes' then return jsonb_build_object('outcome','invalid_observed_time'); end if;
  if p_latitude is not null and not exists(
      select from public.loan_accounts a join public.contact_preferences cp on (cp.org_id,cp.borrower_id)=(a.org_id,a.borrower_id)
      where a.id=c.account_id and cp.channel='visit' and cp.purpose='field_location_evidence' and cp.permitted
        and cp.recorded_at<=p_observed_at and cp.expires_at>now_at)
     then return jsonb_build_object('outcome','location_permission_missing'); end if;
  insert into public.activities(org_id,case_id,actor_id,kind,language,original_words,observed_at,latitude_cell,longitude_cell,accuracy_m)
    values(c.org_id,c.id,actor,p_kind,p_language,p_words,p_observed_at,round(p_latitude,2),round(p_longitude,2),p_accuracy)
    returning id into latest_activity;
  answer := jsonb_build_object('outcome','accepted','activity_id',latest_activity,'replay',false);
  insert into public.delivery_receipts(org_id,actor_id,operation_id,request_hash,result) values(c.org_id,actor,p_operation,digest,answer);
  perform riq_private.audit(c.org_id,actor,c.id,null,'field_activity','accepted_'||p_kind);
  return answer;
end $$;

alter table public.field_leases enable row level security;
alter table public.activities enable row level security;
alter table public.delivery_receipts enable row level security;
revoke all on public.field_leases,public.activities,public.delivery_receipts from public,anon,authenticated;
grant select on public.activities to authenticated;
create policy bound_activity on public.activities for select
using(riq_private.staff_case(case_id,array['l1','l2','agent']));
revoke all on function riq_private.portal_member(uuid,uuid),riq_private.lock_delivery_member(uuid),
  riq_private.delivery_member(uuid) from public,anon,authenticated;
grant execute on function riq_private.delivery_member(uuid) to authenticated;
revoke all on function public.issue_field_lease(uuid),
  public.submit_field_activity(uuid,uuid,uuid,text,text,text,timestamptz,numeric,numeric,integer) from public,anon;
grant execute on function public.issue_field_lease(uuid),
  public.submit_field_activity(uuid,uuid,uuid,text,text,text,timestamptz,numeric,numeric,integer) to authenticated;
