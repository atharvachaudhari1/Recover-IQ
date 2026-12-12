-- Reviews are separate from device evidence and always preserve the original observation.
alter table public.activities add unique(org_id,case_id,id);
alter table public.activities add column redacted_at timestamptz;
create table public.field_visit_reviews (
  activity_id uuid primary key,
  org_id uuid not null,
  case_id uuid not null,
  reviewer_id uuid not null,
  outcome text not null check(outcome in ('confirmed','insufficient')),
  reviewed_at timestamptz not null default clock_timestamp(),
  foreign key(org_id,case_id,activity_id) references public.activities(org_id,case_id,id),
  foreign key(org_id,reviewer_id) references public.memberships(org_id,id)
);
alter table public.field_visit_reviews enable row level security;
revoke all on public.field_visit_reviews from public,anon,authenticated;
grant select(activity_id,outcome,reviewed_at) on public.field_visit_reviews to authenticated;
create policy visit_review_scope on public.field_visit_reviews for select to authenticated
  using (riq_private.case_member(case_id,auth.uid(),array['l1','l2','agent']) is not null);

create function public.review_field_visit(p_activity uuid,p_outcome text)
returns text language plpgsql security definer set search_path='' as $$
declare a public.activities; reviewer uuid; existing text;
begin
  select * into a from public.activities where id=p_activity;
  if not found then return 'permission_denied'; end if;
  perform riq_private.lock_org(a.org_id);
  reviewer := riq_private.lock_case_member(a.case_id,auth.uid(),array['l1','l2']);
  if reviewer is null or reviewer=a.actor_id then return 'permission_denied'; end if;
  select * into strict a from public.activities where id=p_activity for share;
  if a.kind<>'visit' or a.redacted_at is not null or p_outcome is null or p_outcome not in ('confirmed','insufficient')
    or (p_outcome='confirmed' and (a.latitude_cell is null or a.accuracy_m>1000
      or a.observed_at<clock_timestamp()-interval '7 days')) then return 'insufficient_location_evidence'; end if;
  insert into public.field_visit_reviews(activity_id,org_id,case_id,reviewer_id,outcome)
    values(a.id,a.org_id,a.case_id,reviewer,p_outcome) on conflict(activity_id) do nothing;
  if found then
    perform riq_private.audit(a.org_id,reviewer,a.case_id,null,'visit_evidence_review',p_outcome);
    return 'recorded';
  end if;
  select outcome into strict existing from public.field_visit_reviews where activity_id=a.id;
  return case when existing=p_outcome then 'recorded' else 'already_reviewed' end;
end $$;
revoke all on function public.review_field_visit(uuid,text) from public,anon;
grant execute on function public.review_field_visit(uuid,text) to authenticated;
create trigger signal_evidence_review after insert on public.field_visit_reviews
  for each row execute function riq_private.signal_case_change();
create trigger signal_evidence_redaction after update of redacted_at on public.activities
  for each row execute function riq_private.signal_case_change();

-- Redaction is opt-in, per synthetic tenant. Financial rows and audit hashes are retained.
create table riq_private.synthetic_enrollment (
  org_id uuid primary key references public.organizations(id),
  enrolled_at timestamptz not null default clock_timestamp()
);
revoke all on riq_private.synthetic_enrollment from public,anon,authenticated,service_role;

create or replace function public.run_demo_maintenance(p_org uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p uuid; expired integer; purged integer; escalated integer := 0;
begin
  perform riq_private.lock_org(p_org);
  for p in select id from public.promises where org_id=p_org and state in ('active','partial') and due_at<now()
    order by due_at,id limit 50 loop
    if riq_private.escalate_promise(p)='broken' then escalated := escalated+1; end if;
  end loop;
  if not exists(select from riq_private.synthetic_enrollment where org_id=p_org) then
    return jsonb_build_object('escalated_promises',escalated,'retention_enabled',false);
  end if;
  delete from public.field_leases where id in (
    select id from public.field_leases where org_id=p_org and expires_at<now()-interval '7 days'
      order by expires_at,id limit 100
  );
  get diagnostics expired = row_count;
  update public.activities set original_words='(expired synthetic field evidence)',
    latitude_cell=null,longitude_cell=null,accuracy_m=null,redacted_at=clock_timestamp() where id in (
      select id from public.activities where org_id=p_org and redacted_at is null
        and accepted_at<now()-interval '30 days' order by accepted_at,id limit 100
    );
  get diagnostics purged = row_count;
  if purged>0 then perform riq_private.audit(p_org,null,null,null,'synthetic_evidence_retention','expired_details_redacted'); end if;
  return jsonb_build_object('escalated_promises',escalated,'retention_enabled',true,
    'expired_lease_records',expired,'redacted_activities',purged);
end $$;
