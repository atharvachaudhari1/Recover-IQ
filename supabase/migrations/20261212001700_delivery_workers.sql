alter table public.outbox_jobs drop constraint outbox_jobs_state_check;
alter table public.outbox_jobs add check(state in ('pending','simulated','blocked','sending','accepted','review'));
alter table public.outbox_jobs
  add column attempts integer not null default 0,
  add column next_attempt_at timestamptz,
  add column claim_id uuid,
  add column claimed_at timestamptz,
  add column provider_reference text unique check(provider_reference is null or provider_reference ~ '^[A-Za-z0-9_.=+/-]{1,240}$'),
  add column transport text check(transport is null or transport in ('local_adapter','whatsapp_test')),
  add column delivery_status text check(delivery_status is null or delivery_status in ('sent','failed','delivered','read'));

-- Existing caps also cover in-flight or uncertain external delivery.
create or replace function riq_private.evaluate_contact(target uuid, actor uuid, channel_key text, purpose_key text,
    template_key text, expected_version bigint, t timestamptz, ignore_action uuid default null)
returns table(decision text, reason text, policy_id uuid, reservation_minutes integer)
language plpgsql set search_path='' as $$
declare
  c public.cases;
  account public.loan_accounts;
  v public.policy_versions;
  subject uuid;
  cfg jsonb;
  cutoff timestamptz;
  total integer;
  per_channel integer;
begin
  select * into strict c from public.cases where id=target;
  select * into strict account from public.loan_accounts where id=c.account_id;
  v := riq_private.effective_policy(account.org_id,account.branch_id,account.portfolio_id,t);
  policy_id := v.id;
  cfg := v.config;
  select user_id into subject from public.memberships where org_id=c.org_id and id=actor;
  decision := 'DENY';
  if actor is null or actor is distinct from riq_private.lock_case_member(target,subject,array['l1','l2','agent']) then
    reason := 'permission_denied';
  elsif c.version is distinct from expected_version then reason := 'stale_case';
  elsif c.status<>'open' then reason := 'case_inactive';
  elsif policy_id is null then reason := 'no_active_policy';
  elsif riq_private.case_hold(c.id) is not null then
    decision := 'REVIEW'; reason := 'active_hold';
  elsif purpose_key is distinct from 'repayment_reminder'
    or cfg->'templates'->>channel_key is distinct from template_key then reason := 'template_or_purpose_denied';
  else
    perform 1 from public.contact_preferences cp where
      (cp.org_id,cp.borrower_id,cp.channel,cp.purpose)=(c.org_id,account.borrower_id,channel_key,purpose_key)
       and cp.permitted and cp.recorded_at<=t and cp.expires_at>t for share;
    if not found then reason := 'contact_permission_missing';
    elsif riq_private.in_contact_window(cfg,t) is distinct from true then reason := 'outside_contact_window';
    else
      cutoff := t-make_interval(mins=>(cfg->>'window_minutes')::int);
      select count(*), count(*) filter(where r.channel=channel_key) into total,per_channel
      from public.recovery_actions r join public.cases other on (other.org_id,other.id)=(r.org_id,r.case_id)
      join public.loan_accounts loan on (loan.org_id,loan.id)=(other.org_id,other.account_id)
      join public.outbox_jobs j on (j.org_id,j.action_id)=(r.org_id,r.id)
      where r.org_id=c.org_id and loan.borrower_id=account.borrower_id and r.id is distinct from ignore_action
        and ((j.state='pending' and r.reserved_until>t) or (j.state in ('simulated','sending','accepted','review') and r.dispatched_at>cutoff));
      if total>=(cfg->>'global_cap')::int then reason := 'cross_channel_limit';
      elsif per_channel>=(cfg->>'channel_cap')::int then reason := 'channel_limit';
      else
        decision := 'ALLOW'; reason := 'capacity_reserved';
        reservation_minutes := (cfg->>'reservation_minutes')::int;
      end if;
    end if;
  end if;
  return next;
end $$;

create function public.claim_contact_job(p_job uuid,p_sandbox_org uuid,p_whatsapp boolean,p_disabled text[] default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  j public.outbox_jobs; a public.recovery_actions; verdict record; t timestamptz; result text;
begin
  select * into j from public.outbox_jobs where id=p_job and org_id=p_sandbox_org;
  if not found then return '{"state":"missing"}'::jsonb; end if;
  perform riq_private.lock_org(j.org_id);
  select * into strict j from public.outbox_jobs where id=p_job for update;
  if j.state<>'pending' then return jsonb_build_object('state',j.state); end if;
  t := clock_timestamp();
  if coalesce(j.next_attempt_at,t)>t then return '{"state":"waiting"}'::jsonb; end if;
  select * into strict a from public.recovery_actions where (org_id,id)=(j.org_id,j.action_id);
  if a.channel=any(p_disabled) then
    update public.outbox_jobs set state='blocked',reason='adapter_disabled',processed_at=t where id=j.id;
    perform riq_private.audit(a.org_id,a.actor_id,a.case_id,a.policy_id,'dispatch','adapter_disabled');
    return '{"state":"blocked"}'::jsonb;
  end if;
  if a.channel<>'whatsapp' or p_whatsapp is distinct from true then
    result := riq_private.simulate_dispatch(j.id);
    if result='simulated' then update public.outbox_jobs set transport='local_adapter' where id=j.id; end if;
    return jsonb_build_object('state',result);
  end if;
  if a.decision<>'ALLOW' or t>=a.reserved_until then
    return jsonb_build_object('state',riq_private.simulate_dispatch(j.id));
  end if;
  select * into strict verdict from riq_private.evaluate_contact(a.case_id,a.actor_id,a.channel,a.purpose,
    a.template,a.case_version,t,a.id);
  if verdict.decision<>'ALLOW' or verdict.policy_id is distinct from a.policy_id then
    return jsonb_build_object('state',riq_private.simulate_dispatch(j.id));
  end if;
  update public.recovery_actions set dispatched_at=t where id=a.id;
  update public.outbox_jobs set state='sending',transport='whatsapp_test',claim_id=gen_random_uuid(),
    claimed_at=t,attempts=attempts+1 where id=j.id returning * into j;
  perform riq_private.audit(a.org_id,a.actor_id,a.case_id,a.policy_id,'dispatch','test_provider_claimed');
  return jsonb_build_object('state',j.state,'claim_id',j.claim_id,'case_id',a.case_id,'template',a.template);
end $$;

create function public.finish_contact_job(p_job uuid,p_claim uuid,p_state text,p_ref text default null)
returns text language plpgsql security definer set search_path='' as $$
declare j public.outbox_jobs; a public.recovery_actions; t timestamptz; resolved text;
begin
  if p_state is null or p_state not in ('accepted','retry','review')
    or (p_state='accepted' and coalesce(p_ref,'') !~ '^[A-Za-z0-9_.=+/-]{1,240}$')
    or (p_state<>'accepted' and p_ref is not null) then return 'invalid_result'; end if;
  select * into j from public.outbox_jobs where id=p_job;
  if not found then return 'missing'; end if;
  perform riq_private.lock_org(j.org_id);
  select * into strict j from public.outbox_jobs where id=p_job for update;
  if j.state<>'sending' or j.claim_id is distinct from p_claim then return j.state; end if;
  select * into strict a from public.recovery_actions where (org_id,id)=(j.org_id,j.action_id);
  t := clock_timestamp();
  resolved := case when p_state='retry' and j.attempts<3 and t+interval '1 minute'<a.reserved_until then 'pending'
    when p_state='retry' then 'blocked' else p_state end;
  if p_state='retry' then update public.recovery_actions set dispatched_at=null where id=a.id; end if;
  update public.outbox_jobs set state=resolved,reason=case p_state when 'accepted' then 'provider_accepted'
    when 'retry' then 'provider_throttled' else 'provider_result_uncertain' end,
    provider_reference=p_ref,processed_at=case when resolved<>'pending' then t end,
    next_attempt_at=case when resolved='pending' then t+interval '1 minute' end where id=j.id;
  perform riq_private.audit(a.org_id,a.actor_id,a.case_id,a.policy_id,'dispatch','whatsapp_test/'||resolved);
  return resolved;
end $$;

create function public.pending_contact_jobs(p_org uuid)
returns uuid[] language sql stable security definer set search_path='' as $$
  select array(select id from public.outbox_jobs where org_id=p_org and
    ((state='pending' and (next_attempt_at is null or next_attempt_at<=statement_timestamp()))
      or (state='sending' and claimed_at<statement_timestamp()-interval '2 minutes'))
    order by created_at,id limit 20);
$$;

create function public.expire_contact_claim(p_job uuid,p_org uuid)
returns void language plpgsql security definer set search_path='' as $$
declare j public.outbox_jobs;
begin
  select * into j from public.outbox_jobs where id=p_job and org_id=p_org
    and state='sending' and claimed_at<statement_timestamp()-interval '2 minutes';
  if found then perform public.finish_contact_job(j.id,j.claim_id,'review'); end if;
end $$;

create function public.run_demo_maintenance(p_org uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p uuid; expired integer; escalated integer := 0;
begin
  perform riq_private.lock_org(p_org);
  for p in select id from public.promises where org_id=p_org and state in ('active','partial') and due_at<now()
    order by due_at,id limit 50 loop
    if riq_private.escalate_promise(p)='broken' then escalated := escalated+1; end if;
  end loop;
  delete from public.field_leases where org_id=p_org and expires_at<now()-interval '7 days';
  get diagnostics expired = row_count;
  return jsonb_build_object('escalated_promises',escalated,'expired_lease_records',expired);
end $$;

create function public.rescore_demo_case(p_org uuid,p_case uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if not exists(select from public.cases where id=p_case and org_id=p_org) then return false; end if;
  perform riq_private.score_case(p_case);
  return true;
end $$;

create function public.demo_checkpoint_head(p_org uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('organization',org_id,'sequence',seq,'hash',hash,'verified',
    riq_private.verify_chain(org_id)->'valid')
  from public.audit_heads where org_id=p_org;
$$;

create function public.record_contact_delivery(p_org uuid,p_ref text,p_status text)
returns boolean language plpgsql security definer set search_path='' as $$
declare j public.outbox_jobs; a public.recovery_actions;
  progression text[] := array['sent','failed','delivered','read'];
begin
  if p_status is null or not p_status=any(progression) then return false; end if;
  perform riq_private.lock_org(p_org);
  select * into j from public.outbox_jobs where org_id=p_org and provider_reference=p_ref and state='accepted' for update;
  if not found then return false; end if;
  if array_position(progression,p_status)<=coalesce(array_position(progression,j.delivery_status),0) then return true; end if;
  update public.outbox_jobs set delivery_status=p_status where id=j.id;
  select * into strict a from public.recovery_actions where id=j.action_id and org_id=j.org_id;
  perform riq_private.audit(a.org_id,a.actor_id,a.case_id,a.policy_id,'delivery','whatsapp_test/'||p_status);
  return true;
end $$;
revoke all on function public.record_contact_delivery(uuid,text,text) from public,anon,authenticated;
grant execute on function public.record_contact_delivery(uuid,text,text) to service_role;

revoke all on function public.claim_contact_job(uuid,uuid,boolean,text[]),public.finish_contact_job(uuid,uuid,text,text),
  public.pending_contact_jobs(uuid),public.expire_contact_claim(uuid,uuid),public.run_demo_maintenance(uuid),
  public.rescore_demo_case(uuid,uuid),public.demo_checkpoint_head(uuid) from public,anon,authenticated;
grant execute on function public.claim_contact_job(uuid,uuid,boolean,text[]),public.finish_contact_job(uuid,uuid,text,text),
  public.pending_contact_jobs(uuid),public.expire_contact_claim(uuid,uuid),public.run_demo_maintenance(uuid),
  public.rescore_demo_case(uuid,uuid),public.demo_checkpoint_head(uuid) to service_role;
