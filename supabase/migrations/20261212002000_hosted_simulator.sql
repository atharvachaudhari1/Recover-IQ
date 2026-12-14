-- The operator can finish a hosted synthetic intent, using the same ledger
-- entry point as the local signed simulator. The issuer key stays in Postgres.
create function public.capture_hosted_demo_payment(p_org uuid,p_intent uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  i public.payment_intents;
  raw text;
  key_material bytea;
  financial uuid;
  event_id uuid;
  occurred timestamptz;
begin
  if not exists(select from riq_private.synthetic_enrollment where org_id=p_org) then
    return '{"outcome":"synthetic_scope_required"}'::jsonb;
  end if;
  perform riq_private.lock_org(p_org);
  select * into i from public.payment_intents where id=p_intent and org_id=p_org and mode='local_simulation' for update;
  if not found then return '{"outcome":"unknown_intent"}'::jsonb; end if;
  financial := substr(encode(sha256(convert_to('hosted-demo-money:'||i.id,'UTF8')),'hex'),1,32)::uuid;
  event_id := substr(encode(sha256(convert_to('hosted-demo-event:'||i.id,'UTF8')),'hex'),1,32)::uuid;
  select effective_at into occurred from public.payment_events where provider_event_id=event_id and intent_id=i.id;
  if occurred is null then
    occurred := clock_timestamp();
    if i.state<>'pending' or occurred>=i.expires_at then return '{"outcome":"checkout_inactive"}'::jsonb; end if;
  end if;
  raw := jsonb_build_object('issuer','recover-iq-local-sandbox-v1','event_id',event_id,'financial_id',financial,
    'intent_id',i.id,'kind','capture','amount_minor',i.amount_minor::text,'currency','INR',
    'effective_at',to_char(occurred at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'))::text;
  select secret into strict key_material from riq_private.sandbox_signing where singleton;
  return riq_private.ingest_sandbox_payment(raw,encode(extensions.hmac(convert_to(raw,'UTF8'),key_material,'sha256'),'hex'));
end $$;
revoke all on function public.capture_hosted_demo_payment(uuid,uuid) from public,anon,authenticated;
grant execute on function public.capture_hosted_demo_payment(uuid,uuid) to service_role;
alter policy visit_review_scope on public.field_visit_reviews
  using (riq_private.staff_case(case_id,array['l1','l2','agent']));
