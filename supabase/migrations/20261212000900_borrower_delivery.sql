create table public.promises (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  case_id uuid not null,
  actor_id uuid not null,
  policy_id uuid not null,
  amount_minor bigint not null check(amount_minor between 1 and 999999999999999),
  created_at timestamptz not null default clock_timestamp(),
  due_on date not null,
  due_at timestamptz not null,
  timezone text not null,
  state text not null default 'active' check(state in ('active','broken','superseded','fulfilled','partial')),
  changed_at timestamptz,
  unique(org_id,case_id,id),
  foreign key(org_id,case_id) references public.cases(org_id,id),
  foreign key(org_id,actor_id) references public.memberships(org_id,id),
  foreign key(org_id,policy_id) references public.policy_versions(org_id,id)
);
create unique index active_promise on public.promises(org_id,case_id) where state in ('active','partial');
create index promise_due on public.promises(due_at,id) where state in ('active','partial');
create table public.disputes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  case_id uuid not null,
  actor_id uuid not null,
  owner_id uuid,
  category text not null check(category in ('balance','identity','servicing','other')),
  summary text not null check(char_length(summary) between 1 and 2000),
  opened_at timestamptz not null default clock_timestamp(),
  state text not null default 'open' check(state in ('open','resolved')),
  resolved_at timestamptz,
  resolved_by uuid,
  resolution text check(resolution in ('source_reviewed','corrected_externally','duplicate')),
  unique(org_id,case_id,id),
  foreign key(org_id,case_id) references public.cases(org_id,id),
  foreign key(org_id,actor_id) references public.memberships(org_id,id),
  foreign key(org_id,owner_id) references public.memberships(org_id,id),
  foreign key(org_id,resolved_by) references public.memberships(org_id,id),
  check((state='resolved')=(resolved_at is not null and resolved_by is not null and resolution is not null))
);
create unique index open_dispute on public.disputes(org_id,case_id,category) where state='open';
alter table public.case_inputs add column workflow_dispute_hold boolean not null default false;
alter table public.work_items drop constraint work_items_reason_check;
alter table public.work_items
  add check(reason in ('no_qualified_agent','contact_review','broken_promise','dispute_review')),
  add column promise_id uuid,
  add column dispute_id uuid,
  add column owner_id uuid,
  add foreign key(org_id,case_id,promise_id) references public.promises(org_id,case_id,id),
  add foreign key(org_id,case_id,dispute_id) references public.disputes(org_id,case_id,id),
  add foreign key(org_id,owner_id) references public.memberships(org_id,id),
  add check((reason='broken_promise')=(promise_id is not null)),
  add check((reason='dispute_review')=(dispute_id is not null));
drop index public.work_open;
create unique index work_open on public.work_items(org_id,case_id,reason)
  where resolved_at is null and promise_id is null and dispute_id is null;
create unique index work_promise_once on public.work_items(promise_id) where promise_id is not null;
create unique index work_dispute_once on public.work_items(dispute_id) where dispute_id is not null;

create function riq_private.case_manager(target uuid) returns uuid
language sql stable set search_path='' as $$
  select m.id from public.cases c join public.loan_accounts a on (a.org_id,a.id)=(c.org_id,c.account_id)
    join public.membership_scopes s on (s.org_id,s.branch_id,s.portfolio_id)=(a.org_id,a.branch_id,a.portfolio_id)
    join public.memberships m on (m.org_id,m.id)=(s.org_id,s.membership_id)
    where c.id=target and m.active and m.role in ('l1','l2') order by (m.role='l2') desc,m.id limit 1;
$$;

create function public.submit_borrower_request(p_case uuid,p_operation uuid,p_kind text,p_body jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  c public.cases;
  a public.loan_accounts;
  actor uuid;
  policy public.policy_versions;
  receipt public.delivery_receipts;
  digest text;
  answer jsonb;
  created uuid;
  assigned_owner uuid;
  amount bigint;
  due_on date;
  cutoff timestamptz;
  tz text;
  category_key text;
  words text;
  t timestamptz;
begin
  select * into c from public.cases where id=p_case;
  if not found or not riq_private.delivery_member(p_case) then
    perform riq_private.record_denied(p_case,'borrower_request');
    return '{"outcome":"permission_denied"}'::jsonb;
  end if;
  perform riq_private.lock_org(c.org_id);
  select * into strict c from public.cases where id=p_case;
  actor := riq_private.lock_delivery_member(p_case);
  if actor is null or c.status<>'open' then return '{"outcome":"permission_denied"}'::jsonb; end if;
  if p_operation is null or jsonb_typeof(p_body) is distinct from 'object' or
    octet_length(p_body::text)>12000 or coalesce(p_kind,'') not in ('promise','dispute') then
    return '{"outcome":"invalid_request"}'::jsonb;
  end if;
  digest := encode(sha256(convert_to(jsonb_build_array('borrower-v1',p_case,p_kind,p_body)::text,'UTF8')),'hex');
  select * into receipt from public.delivery_receipts where (org_id,actor_id,operation_id)=(c.org_id,actor,p_operation);
  if found then
    return case when receipt.request_hash=digest then receipt.result || '{"replay":true}'::jsonb
      else '{"outcome":"operation_conflict"}'::jsonb end;
  end if;
  select * into strict a from public.loan_accounts where id=c.account_id;
  t := clock_timestamp();
  policy := riq_private.effective_policy(a.org_id,a.branch_id,a.portfolio_id,t);
  if p_kind='promise' then
    if coalesce(p_body->>'amount_minor','') !~ '^[1-9][0-9]{0,14}$'
      or coalesce(p_body->>'due_on','') !~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$' then
      return '{"outcome":"invalid_promise"}'::jsonb;
    end if;
    if policy.id is null then return '{"outcome":"no_active_policy"}'::jsonb; end if;
    amount := (p_body->>'amount_minor')::bigint;
    begin
      due_on := (p_body->>'due_on')::date;
    exception when datetime_field_overflow or invalid_datetime_format then
      return '{"outcome":"invalid_promise"}'::jsonb;
    end;
    tz := policy.config->>'timezone';
    cutoff := (due_on+time '23:59:59.999999') at time zone tz;
    if amount>a.opening_due_minor or cutoff<=t or cutoff>t+interval '91 days' then
      return '{"outcome":"invalid_promise"}'::jsonb;
    end if;
    update public.promises set state='superseded',changed_at=t where org_id=c.org_id and case_id=c.id and state in ('active','partial');
    insert into public.promises(org_id,case_id,actor_id,policy_id,amount_minor,due_on,due_at,timezone)
      values(c.org_id,c.id,actor,policy.id,amount,due_on,cutoff,tz) returning id into created;
  else
    category_key := p_body->>'category'; words := p_body->>'summary';
    if coalesce(category_key,'') not in ('balance','identity','servicing','other') or
       coalesce(char_length(trim(words)),0) not between 1 and 2000 then return '{"outcome":"invalid_dispute"}'::jsonb; end if;
    if exists(select from public.disputes where org_id=c.org_id and case_id=c.id and category=category_key and state='open') then
      return '{"outcome":"dispute_already_open"}'::jsonb;
    end if;
    assigned_owner := riq_private.case_manager(c.id);
    insert into public.disputes(org_id,case_id,actor_id,owner_id,category,summary)
      values(c.org_id,c.id,actor,assigned_owner,category_key,words) returning id into created;
    insert into public.work_items(org_id,case_id,reason,dispute_id,owner_id)
      values(c.org_id,c.id,'dispute_review',created,assigned_owner);
    insert into public.case_inputs(org_id,case_id,hold_reason,workflow_dispute_hold) values(c.org_id,c.id,'dispute',true)
      on conflict(case_id) do update set hold_reason='dispute',workflow_dispute_hold=true
      where public.case_inputs.hold_reason is null;
  end if;
  answer := jsonb_build_object('outcome','accepted','record_id',created,'replay',false);
  insert into public.delivery_receipts(org_id,actor_id,operation_id,request_hash,result) values(c.org_id,actor,p_operation,digest,answer);
  perform riq_private.audit(c.org_id,actor,c.id,policy.id,p_kind,'accepted');
  return answer;
end $$;

create function public.resolve_dispute(p_dispute uuid,p_resolution text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare d public.disputes; actor uuid; t timestamptz;
begin
  select * into d from public.disputes where id=p_dispute;
  if not found or not riq_private.staff_case(d.case_id,array['l1','l2']) then return '{"outcome":"permission_denied"}'::jsonb; end if;
  perform riq_private.lock_org(d.org_id);
  select * into strict d from public.disputes where id=p_dispute for update;
  actor := riq_private.lock_case_member(d.case_id,auth.uid(),array['l1','l2']);
  if actor is null or (actor is distinct from d.owner_id and
    not riq_private.staff_case(d.case_id,array['l1'])) then return '{"outcome":"permission_denied"}'::jsonb; end if;
  if d.state='resolved' then return '{"outcome":"already_resolved"}'::jsonb; end if;
  if coalesce(p_resolution,'') not in ('source_reviewed','corrected_externally','duplicate') then return '{"outcome":"invalid_resolution"}'::jsonb; end if;
  t := clock_timestamp();
  update public.disputes set state='resolved',resolved_at=t,resolved_by=actor,resolution=p_resolution where id=d.id;
  update public.work_items set resolved_at=t where org_id=d.org_id and dispute_id=d.id;
  if not exists(select from public.disputes where org_id=d.org_id and case_id=d.case_id and state='open') then
    update public.case_inputs set hold_reason=null,workflow_dispute_hold=false
      where case_id=d.case_id and hold_reason='dispute' and workflow_dispute_hold;
  end if;
  perform riq_private.audit(d.org_id,actor,d.case_id,null,'dispute_resolution',p_resolution);
  return '{"outcome":"resolved"}'::jsonb;
end $$;

create function riq_private.escalate_promise(target uuid) returns text
language plpgsql set search_path='' as $$
declare p public.promises; t timestamptz:=clock_timestamp();
begin
  select * into p from public.promises where id=target;
  if not found then return 'missing'; end if;
  perform riq_private.lock_org(p.org_id);
  select * into strict p from public.promises where id=target for update;
  if p.state not in ('active','partial') or p.due_at>=t then return p.state; end if;
  update public.promises set state='broken',changed_at=t where id=target;
  insert into public.work_items(org_id,case_id,reason,promise_id,owner_id)
    values(p.org_id,p.case_id,'broken_promise',p.id,riq_private.case_manager(p.case_id)) on conflict do nothing;
  perform riq_private.audit(p.org_id,null,p.case_id,p.policy_id,'promise_escalation','broken');
  return 'broken';
end $$;

alter table public.promises enable row level security;
alter table public.disputes enable row level security;
revoke all on public.promises,public.disputes from public,anon,authenticated;
grant select on public.promises,public.disputes to authenticated;
create policy promise_read on public.promises for select using(riq_private.delivery_member(case_id));
create policy dispute_read on public.disputes for select using(riq_private.delivery_member(case_id));
revoke all on function riq_private.case_manager(uuid),riq_private.escalate_promise(uuid) from public,anon,authenticated;
revoke all on function public.submit_borrower_request(uuid,uuid,text,jsonb),public.resolve_dispute(uuid,text) from public,anon;
grant execute on function public.submit_borrower_request(uuid,uuid,text,jsonb),public.resolve_dispute(uuid,text) to authenticated;
