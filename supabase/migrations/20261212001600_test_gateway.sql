alter table public.payment_intents drop constraint payment_intents_mode_check;
alter table public.payment_intents add check(mode in ('local_simulation','razorpay_test'));
alter table public.receipts drop constraint receipts_mode_check;
alter table public.receipts add check(mode in ('local_simulation','razorpay_test'));

create table public.gateway_checkouts (
  intent_id uuid primary key,
  org_id uuid not null,
  case_id uuid not null,
  kind text not null check (kind in ('order','link')),
  provider_id text unique,
  checkout_url text,
  foreign key (org_id,case_id,intent_id) references public.payment_intents(org_id,case_id,id),
  check (provider_id is null or provider_id ~ '^(order|plink)_[A-Za-z0-9]+$'),
  check (checkout_url is null or checkout_url ~ '^https://rzp[.]io/[A-Za-z0-9/_-]+$')
);
alter table public.gateway_checkouts enable row level security;
revoke all on public.gateway_checkouts from public, anon, authenticated, service_role;
grant select on public.gateway_checkouts to authenticated, service_role;
create policy scoped_checkout on public.gateway_checkouts for select to authenticated
  using (riq_private.delivery_member(case_id));

-- A case has one external checkout during its payable window. A timed-out create
-- remains reserved for reconciliation, so a retry cannot create a second resource.
create function public.reserve_test_checkout(
  p_case uuid, p_operation uuid, p_amount bigint, p_kind text, p_org uuid, p_subject uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  c public.cases; actor uuid; i public.payment_intents; g public.gateway_checkouts;
  due bigint; t timestamptz;
begin
  if p_operation is null or p_kind is null or p_kind not in ('order','link') then
    return '{"outcome":"invalid_checkout"}'::jsonb;
  end if;
  select * into c from public.cases where id=p_case and org_id=p_org;
  if not found or p_subject is null then return '{"outcome":"permission_denied"}'::jsonb; end if;
  perform riq_private.lock_org(c.org_id);
  select * into strict c from public.cases where id=p_case for update;
  actor := riq_private.lock_case_member(c.id,p_subject,array['l1','l2','agent']);
  if actor is null then
    select m.id into actor from public.memberships m
      where m.id=riq_private.portal_member(c.id,p_subject) and m.active for share;
    if actor is distinct from riq_private.portal_member(c.id,p_subject) then actor := null; end if;
  end if;
  if actor is null then return '{"outcome":"permission_denied"}'::jsonb; end if;
  t := clock_timestamp();
  select * into i from public.payment_intents where (org_id,actor_id,operation_id)=(c.org_id,actor,p_operation);
  if found then
    select * into g from public.gateway_checkouts where intent_id=i.id;
    if g.kind is distinct from p_kind or i.case_id is distinct from p_case or i.amount_minor is distinct from p_amount then
      return '{"outcome":"operation_conflict"}'::jsonb;
    end if;
    if i.state<>'pending' or i.expires_at<=t then return '{"outcome":"checkout_inactive"}'::jsonb; end if;
    return jsonb_build_object('outcome',case when g.provider_id is null then 'binding_pending' else 'ready' end,
      'intent_id',i.id,'provider_id',g.provider_id,'checkout_url',g.checkout_url,'amount_minor',i.amount_minor);
  end if;
  select opening_due_minor-c.confirmed_net_minor into strict due from public.loan_accounts where id=c.account_id;
  if p_amount is null or p_amount not between 100 and due or c.status<>'open' then
    return '{"outcome":"invalid_amount_or_case_state"}'::jsonb;
  end if;
  if exists(select 1 from public.payment_intents other where other.case_id=c.id and
    ((other.mode='razorpay_test' and other.state='pending' and (other.expires_at>t or exists (
      select 1 from public.gateway_checkouts unknown where unknown.intent_id=other.id
        and (unknown.provider_id is null or unknown.kind='order')
    ))) or (other.mode='local_simulation' and other.state='captured'))) then
    return '{"outcome":"checkout_conflict"}'::jsonb;
  end if;
  insert into public.payment_intents(org_id,case_id,actor_id,operation_id,amount_minor,created_at,expires_at,mode)
  values(c.org_id,c.id,actor,p_operation,p_amount,t,t+interval '30 minutes','razorpay_test') returning * into i;
  insert into public.gateway_checkouts(intent_id,org_id,case_id,kind) values(i.id,c.org_id,c.id,p_kind);
  perform riq_private.audit(c.org_id,actor,c.id,null,'payment_intent','razorpay_test_reserved');
  return jsonb_build_object('outcome','reserved','intent_id',i.id,'amount_minor',i.amount_minor,
    'expires_at',extract(epoch from i.expires_at)::bigint);
end $$;

create function public.bind_test_checkout(p_intent uuid,p_provider_id text,p_url text)
returns boolean language plpgsql security definer set search_path='' as $$
declare g public.gateway_checkouts;
begin
  select * into g from public.gateway_checkouts where intent_id=p_intent;
  if not found then return false; end if;
  perform riq_private.lock_org(g.org_id);
  if (g.kind='order' and (p_provider_id !~ '^order_[A-Za-z0-9]+$' or p_url is not null))
    or (g.kind='link' and (p_provider_id !~ '^plink_[A-Za-z0-9]+$' or p_url is null))
    or p_provider_id is null then return false; end if;
  update public.gateway_checkouts set provider_id=p_provider_id,checkout_url=p_url
    where intent_id=p_intent and (provider_id is null or (provider_id=p_provider_id and checkout_url is not distinct from p_url));
  return found;
end $$;
revoke all on function public.reserve_test_checkout(uuid,uuid,bigint,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.reserve_test_checkout(uuid,uuid,bigint,text,uuid,uuid) to service_role;
revoke all on function public.bind_test_checkout(uuid,text,text) from public,anon,authenticated;
grant execute on function public.bind_test_checkout(uuid,text,text) to service_role;

-- Shared financial transaction for local simulation and authenticated provider evidence.
create function riq_private.post_payment(
  event_key uuid,intent_key uuid,money_key uuid,refund_key uuid,amount bigint,
  occurred timestamptz,event_kind text,digest text,expected_mode text
) returns jsonb language plpgsql set search_path='' as $$
declare
  intent public.payment_intents; prior_event public.payment_events; current_event uuid;
  case_row public.cases; a public.loan_accounts; prior_posting public.payment_postings;
  original public.payment_postings; posting uuid; remaining bigint; net bigint;
  receipt uuid; why text; entry bigint; received timestamptz;
begin
  select * into intent from public.payment_intents where id=intent_key;
  if not found or intent.mode<>expected_mode then return '{"outcome":"unknown_intent"}'::jsonb; end if;
  perform riq_private.lock_org(intent.org_id);
  -- Provider IDs belong to the single local issuer. Lock before cross-tenant deduplication.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(event_key::text,17));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(money_key::text,25));
  select * into strict intent from public.payment_intents where id=intent_key for update;
  select * into strict case_row from public.cases where id=intent.case_id for update;
  select * into strict a from public.loan_accounts where id=case_row.account_id;
  received := clock_timestamp();
  if intent.mode='local_simulation' and exists(
    select 1 from public.payment_intents external where external.case_id=intent.case_id and external.mode='razorpay_test'
  ) then return '{"outcome":"checkout_conflict"}'::jsonb; end if;
  if intent.mode='razorpay_test' and event_kind='refund' and not exists(
    select 1 from public.payment_postings captured where captured.intent_id=intent.id
      and captured.financial_id=refund_key and captured.reverses is null
  ) then return '{"outcome":"await_capture"}'::jsonb; end if;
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
    insert into public.receipts(org_id,case_id,posting_id,amount_minor,mode) values(intent.org_id,intent.case_id,posting,entry,intent.mode) returning id into receipt;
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
  return jsonb_build_object('outcome',why,'receipt_id',receipt,'mode',intent.mode);
end $$;

create or replace function riq_private.ingest_sandbox_payment(raw text,signature text)
returns jsonb language plpgsql set search_path='' as $$
declare
  body jsonb; key_material bytea; computed bytea;
  event_key uuid; intent_key uuid; money_key uuid; refund_key uuid;
  amount bigint; occurred timestamptz; event_kind text;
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
  return riq_private.post_payment(event_key,intent_key,money_key,refund_key,amount,occurred,event_kind,
    encode(sha256(convert_to(raw,'UTF8')),'hex'),'local_simulation');
end $$;

create function public.accept_test_gateway_event(
  p_org uuid,p_account text,p_event text,p_digest text,p_kind text,p_financial text,
  p_reverses text,p_checkout text,p_amount bigint,p_effective timestamptz
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  intent uuid;
  original uuid;
  prefix text := 'razorpay-test:'||p_account||':';
begin
  if coalesce(p_account,'') !~ '^acc_[A-Za-z0-9]+$' or coalesce(p_event,'') !~ '^[A-Za-z0-9_-]{1,150}$'
    or coalesce(p_digest,'') !~ '^[a-f0-9]{64}$' or p_amount is null or p_amount not between 1 and 999999999999999
    or p_effective is null or p_kind is null or p_kind not in ('capture','refund') then
    return '{"outcome":"invalid_event"}'::jsonb;
  end if;
  if p_kind='capture' then
    if coalesce(p_financial,'') !~ '^pay_[A-Za-z0-9]+$' or p_reverses is not null then
      return '{"outcome":"invalid_event"}'::jsonb;
    end if;
    select intent_id into intent from public.gateway_checkouts where provider_id=p_checkout and org_id=p_org;
    if intent is null then return '{"outcome":"unknown_checkout"}'::jsonb; end if;
  else
    if coalesce(p_financial,'') !~ '^rfnd_[A-Za-z0-9]+$' or coalesce(p_reverses,'') !~ '^pay_[A-Za-z0-9]+$' then
      return '{"outcome":"invalid_event"}'::jsonb;
    end if;
    original := md5(prefix||p_reverses)::uuid;
    select r.intent_id into intent from public.payment_postings r join public.gateway_checkouts g on g.intent_id=r.intent_id
      where g.org_id=p_org and r.financial_id=original and r.reverses is null;
    if intent is null then return '{"outcome":"await_capture"}'::jsonb; end if;
  end if;
  return riq_private.post_payment(md5(prefix||'event:'||p_event)::uuid,intent,
    md5(prefix||p_financial)::uuid,original,p_amount,p_effective,p_kind,p_digest,'razorpay_test');
end $$;
revoke all on function public.accept_test_gateway_event(uuid,text,text,text,text,text,text,text,bigint,timestamptz)
  from public,anon,authenticated;
grant execute on function public.accept_test_gateway_event(uuid,text,text,text,text,text,text,text,bigint,timestamptz)
  to service_role;
revoke all on function riq_private.post_payment(uuid,uuid,uuid,uuid,bigint,timestamptz,text,text,text)
  from public,anon,authenticated,service_role;
