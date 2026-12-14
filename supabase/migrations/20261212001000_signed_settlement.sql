create extension if not exists pgcrypto with schema extensions;
create table riq_private.sandbox_signing (
  singleton boolean primary key default true check(singleton),
  secret bytea not null check(octet_length(secret)=32)
);
insert into riq_private.sandbox_signing(secret) values(extensions.gen_random_bytes(32));
revoke all on riq_private.sandbox_signing from public,anon,authenticated,service_role;

alter table public.cases drop constraint cases_status_check;
alter table public.cases
  add check(status in ('open','paid')),
  add column confirmed_net_minor bigint not null default 0 check(confirmed_net_minor>=0),
  add column paid_at timestamptz,
  add check((status='paid')=(paid_at is not null));

create table public.payment_intents (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  case_id uuid not null,
  actor_id uuid not null,
  operation_id uuid not null,
  amount_minor bigint not null check(amount_minor between 1 and 999999999999999),
  currency text not null default 'INR' check(currency='INR'),
  mode text not null default 'local_simulation' check(mode='local_simulation'),
  state text not null default 'pending' check(state in ('pending','captured','failed')),
  created_at timestamptz not null,
  expires_at timestamptz not null,
  unique(org_id,case_id,id),
  unique(org_id,actor_id,operation_id),
  foreign key(org_id,case_id) references public.cases(org_id,id),
  foreign key(org_id,actor_id) references public.memberships(org_id,id),
  check(expires_at>created_at)
);
create index payment_intent_case on public.payment_intents(org_id,case_id,created_at desc);
create table public.payment_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  case_id uuid not null,
  intent_id uuid not null,
  provider_event_id uuid not null unique,
  kind text not null check(kind in ('capture','refund','failed')),
  body_hash text not null,
  effective_at timestamptz not null,
  received_at timestamptz not null default clock_timestamp(),
  outcome text not null default 'received',
  unique(org_id,case_id,id),
  foreign key(org_id,case_id,intent_id) references public.payment_intents(org_id,case_id,id)
);
create table public.payment_postings (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  case_id uuid not null,
  intent_id uuid not null,
  event_id uuid not null unique,
  financial_id uuid not null unique,
  reverses uuid,
  amount_minor bigint not null,
  currency text not null default 'INR' check(currency='INR'),
  effective_at timestamptz not null,
  unique(org_id,case_id,id),
  foreign key(org_id,case_id,intent_id) references public.payment_intents(org_id,case_id,id),
  foreign key(org_id,case_id,event_id) references public.payment_events(org_id,case_id,id),
  foreign key(org_id,case_id,reverses) references public.payment_postings(org_id,case_id,id),
  check((reverses is null and amount_minor>0) or (reverses is not null and amount_minor<0))
);
create unique index one_capture_per_intent on public.payment_postings(intent_id) where reverses is null;
create index postings_case on public.payment_postings(org_id,case_id,effective_at);
create index refund_source on public.payment_postings(reverses) where reverses is not null;
create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  case_id uuid not null,
  posting_id uuid not null unique,
  amount_minor bigint not null check(amount_minor<>0),
  currency text not null default 'INR' check(currency='INR'),
  mode text not null default 'local_simulation' check(mode='local_simulation'),
  issued_at timestamptz not null default clock_timestamp(),
  foreign key(org_id,case_id) references public.cases(org_id,id),
  foreign key(org_id,case_id,posting_id) references public.payment_postings(org_id,case_id,id)
);
create index receipt_case on public.receipts(org_id,case_id,issued_at desc);

alter table public.work_items drop constraint work_items_reason_check;
alter table public.work_items add check(reason in ('no_qualified_agent','contact_review','broken_promise','dispute_review','payment_reconciliation'));

create or replace view public.case_directory with (security_invoker=true) as
  select c.id,c.org_id,c.created_at,c.status,a.dpd,a.opening_due_minor,a.currency,a.source_version,
    c.confirmed_net_minor,(a.opening_due_minor-c.confirmed_net_minor) as due_minor,c.paid_at
  from public.cases c join public.loan_accounts a on (a.org_id,a.id)=(c.org_id,c.account_id);

create function public.create_payment_intent(p_case uuid,p_operation uuid,p_amount bigint) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  c public.cases; actor uuid; saved public.payment_intents; due bigint; t timestamptz;
begin
  select * into c from public.cases where id=p_case;
  if not found or not riq_private.delivery_member(p_case) then return '{"outcome":"permission_denied"}'::jsonb; end if;
  perform riq_private.lock_org(c.org_id);
  select * into strict c from public.cases where id=p_case for update;
  actor := riq_private.lock_delivery_member(p_case);
  if actor is null then return '{"outcome":"permission_denied"}'::jsonb; end if;
  select * into saved from public.payment_intents where (org_id,actor_id,operation_id)=(c.org_id,actor,p_operation);
  if found then
    if (saved.case_id,saved.amount_minor) is distinct from (p_case,p_amount) then
      return '{"outcome":"operation_conflict"}'::jsonb;
    end if;
    return jsonb_build_object('outcome','created','intent_id',saved.id,'mode',saved.mode,'replay',true);
  end if;
  select opening_due_minor-c.confirmed_net_minor into strict due from public.loan_accounts where id=c.account_id;
  if p_operation is null or p_amount is null or p_amount not between 1 and due or c.status<>'open' then
    return '{"outcome":"invalid_amount_or_case_state"}'::jsonb;
  end if;
  t := clock_timestamp();
  insert into public.payment_intents(org_id,case_id,actor_id,operation_id,amount_minor,created_at,expires_at)
    values(c.org_id,c.id,actor,p_operation,p_amount,t,t+interval '30 minutes') returning * into saved;
  perform riq_private.audit(c.org_id,actor,c.id,null,'payment_intent','sandbox_pending');
  return jsonb_build_object('outcome','created','intent_id',saved.id,'mode',saved.mode,'replay',false);
end $$;

create function riq_private.reconcile_promise_postings(target uuid) returns void
language plpgsql set search_path='' as $$
declare
  p public.promises; total bigint; revised text; t timestamptz := clock_timestamp();
begin
  for p in select * from public.promises where case_id=target and state<>'superseded' order by created_at,id loop
    select coalesce(sum(x.amount_minor + coalesce((select sum(r.amount_minor) from public.payment_postings r
      where r.org_id=x.org_id and r.reverses=x.id),0)),0) into total
    from public.payment_postings x where (x.org_id,x.case_id)=(p.org_id,p.case_id)
      and x.reverses is null and x.effective_at>=p.created_at and x.effective_at<=p.due_at
      and not exists(select from public.promises later where (later.org_id,later.case_id)=(p.org_id,p.case_id)
        and later.created_at>p.created_at and later.created_at<=x.effective_at);
    revised := case when total>=p.amount_minor then 'fulfilled' when p.due_at<t then 'broken'
        when total>0 then 'partial' else 'active' end;
    if revised=p.state then continue; end if;
    if revised in ('active','partial') and exists(select from public.promises later where
        (later.org_id,later.case_id)=(p.org_id,p.case_id) and later.created_at>p.created_at
        and later.state in ('active','partial')) then revised := 'superseded'; end if;
    update public.promises set state=revised,changed_at=t where id=p.id;
    if revised='broken' then
      insert into public.work_items(org_id,case_id,reason,promise_id,owner_id)
        values(p.org_id,p.case_id,'broken_promise',p.id,riq_private.case_manager(p.case_id))
        on conflict (promise_id) where promise_id is not null do update set resolved_at=null;
    elsif revised='fulfilled' then
      update public.work_items set resolved_at=t where org_id=p.org_id and promise_id=p.id and resolved_at is null;
    end if;
    perform riq_private.audit(p.org_id,null,p.case_id,p.policy_id,'promise_reconciliation',revised);
  end loop;
end $$;

create function riq_private.ingest_sandbox_payment(raw text,signature text) returns jsonb
language plpgsql set search_path='' as $$
declare
  body jsonb; key_material bytea; computed bytea; digest text;
  event_key uuid; intent_key uuid; money_key uuid; refund_key uuid;
  amount bigint; occurred timestamptz; received timestamptz; event_kind text;
  intent public.payment_intents; prior_event public.payment_events; current_event uuid;
  case_row public.cases; a public.loan_accounts; prior_posting public.payment_postings;
  original public.payment_postings; posting uuid; remaining bigint; net bigint;
  receipt uuid; why text; entry bigint;
begin
  if raw is null or octet_length(raw)>12000 or coalesce(signature,'') !~ '^[0-9a-f]{64}$' then
    return '{"outcome":"invalid_signature"}'::jsonb;
  end if;
  select secret into strict key_material from riq_private.sandbox_signing where singleton;
  computed := extensions.hmac(convert_to(raw,'UTF8'),key_material,'sha256');
  if sha256(computed)<>sha256(decode(signature,'hex')) then return '{"outcome":"invalid_signature"}'::jsonb; end if;
  begin
    body := raw::jsonb;
    event_key := (body->>'event_id')::uuid;
    intent_key := (body->>'intent_id')::uuid;
    money_key := (body->>'financial_id')::uuid;
    refund_key := (body->>'reverses_financial_id')::uuid;
    amount := (body->>'amount_minor')::bigint;
    occurred := (body->>'effective_at')::timestamptz;
  exception when data_exception then return '{"outcome":"invalid_event"}'::jsonb;
  end;
  event_kind := body->>'kind';
  if body->>'issuer' is distinct from 'recover-iq-local-sandbox-v1' or
     event_key is null or intent_key is null or money_key is null or
     coalesce(event_kind,'') not in ('capture','refund','failed') or occurred is null or
     coalesce(body->>'amount_minor','') !~ '^[1-9][0-9]{0,14}$' or body->>'currency' is distinct from 'INR' or
     (event_kind='refund')<>(refund_key is not null) or body->>'effective_at' !~ 'Z$'
  then return '{"outcome":"invalid_event"}'::jsonb; end if;
  select * into intent from public.payment_intents where id=intent_key;
  if not found then return '{"outcome":"unknown_intent"}'::jsonb; end if;
  perform riq_private.lock_org(intent.org_id);
  -- Provider IDs belong to the single local issuer. Lock before cross-tenant deduplication.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(event_key::text,17));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(money_key::text,25));
  select * into strict intent from public.payment_intents where id=intent_key for update;
  select * into strict case_row from public.cases where id=intent.case_id for update;
  select * into strict a from public.loan_accounts where id=case_row.account_id;
  received := clock_timestamp();
  digest := encode(sha256(convert_to(raw,'UTF8')),'hex');
  select * into prior_event from public.payment_events where provider_event_id=event_key;
  if found then
    if prior_event.intent_id is distinct from intent.id or prior_event.body_hash<>digest then
      perform riq_private.audit(intent.org_id,null,intent.case_id,null,'payment_event','event_conflict');
      return '{"outcome":"event_conflict"}'::jsonb;
    end if;
    return jsonb_build_object('outcome','replay','previous',prior_event.outcome);
  end if;
  insert into public.payment_events(org_id,case_id,intent_id,provider_event_id,kind,body_hash,effective_at)
    values(intent.org_id,intent.case_id,intent.id,event_key,event_kind,digest,occurred) returning id into current_event;
  select * into prior_posting from public.payment_postings where financial_id=money_key;
  if found then
    why := case when prior_posting.intent_id=intent.id and abs(prior_posting.amount_minor)=amount
      and ((event_kind='refund' and prior_posting.amount_minor<0) or (event_kind='capture' and prior_posting.amount_minor>0))
      then 'duplicate_financial' else 'financial_conflict' end;
  elsif occurred>received+interval '2 minutes' or occurred<intent.created_at-interval '2 minutes' then why := 'invalid_effective_time';
  elsif event_kind in ('capture','failed') and (amount<>intent.amount_minor or occurred>=intent.expires_at) then
    why := 'intent_amount_or_expiry_mismatch';
  elsif event_kind='failed' then
    update public.payment_intents set state='failed' where id=intent.id and state='pending';
    why := 'recorded_failure';
  elsif event_kind='capture' then
    if intent.state='captured' or amount>a.opening_due_minor-case_row.confirmed_net_minor then why := 'capture_exceeds_due';
    else entry := amount; end if;
  else
    select * into original from public.payment_postings where financial_id=refund_key and intent_id=intent.id and reverses is null;
    if original.id is not null then
      select original.amount_minor+coalesce(sum(amount_minor),0) into remaining
        from public.payment_postings where org_id=intent.org_id and reverses=original.id;
    end if;
    if remaining is null or amount>remaining or occurred<original.effective_at then why := 'refund_mismatch';
    else entry := -amount; end if;
  end if;
  if entry is not null then
    insert into public.payment_postings(org_id,case_id,intent_id,event_id,financial_id,reverses,amount_minor,effective_at)
      values(intent.org_id,intent.case_id,intent.id,current_event,money_key,original.id,entry,occurred) returning id into posting;
    insert into public.receipts(org_id,case_id,posting_id,amount_minor) values(intent.org_id,intent.case_id,posting,entry) returning id into receipt;
    if entry>0 then update public.payment_intents set state='captured' where id=intent.id; end if;
    select sum(amount_minor) into net from public.payment_postings where org_id=intent.org_id and case_id=intent.case_id;
    update public.cases set confirmed_net_minor=net,
      status=case when net=a.opening_due_minor then 'paid' else 'open' end,
      paid_at=case when net=a.opening_due_minor then received else null end where id=intent.case_id;
    perform riq_private.reconcile_promise_postings(intent.case_id);
    perform riq_private.score_case(intent.case_id);
    why := case when entry>0 then 'capture_posted' else 'refund_posted' end;
  elsif why not in ('duplicate_financial','recorded_failure') then
    insert into public.work_items(org_id,case_id,reason,owner_id)
      values(intent.org_id,intent.case_id,'payment_reconciliation',riq_private.case_manager(intent.case_id)) on conflict do nothing;
  end if;
  update public.payment_events set outcome=why where id=current_event;
  perform riq_private.audit(intent.org_id,null,intent.case_id,null,'payment_event',why);
  return jsonb_build_object('outcome',why,'receipt_id',receipt,'mode','local_simulation');
end $$;

do $$
declare name text;
begin
  foreach name in array array['payment_intents','payment_events','payment_postings','receipts'] loop
    execute format('alter table public.%I enable row level security',name);
    execute format('revoke all on public.%I from public,anon,authenticated',name);
  end loop;
end $$;
grant select on public.payment_intents,public.receipts to authenticated;
create policy visible_intent on public.payment_intents for select using(riq_private.delivery_member(case_id));
create policy visible_receipt on public.receipts for select using(riq_private.delivery_member(case_id));
revoke all on function riq_private.ingest_sandbox_payment(text,text),riq_private.reconcile_promise_postings(uuid)
  from public,anon,authenticated,service_role;
revoke all on function public.create_payment_intent(uuid,uuid,bigint) from public,anon;
grant execute on function public.create_payment_intent(uuid,uuid,bigint) to authenticated;
