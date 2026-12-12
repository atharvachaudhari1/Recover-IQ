create table public.contact_preferences (
  org_id uuid not null references public.organizations(id),
  borrower_id uuid not null,
  channel text not null check(channel in ('sms','whatsapp','email','call','visit')),
  purpose text not null check(purpose='repayment_reminder'),
  permitted boolean not null,
  recorded_at timestamptz not null default now(),
  expires_at timestamptz not null,
  primary key(org_id,borrower_id,channel,purpose),
  foreign key(org_id,borrower_id) references public.borrowers(org_id,id),
  check(expires_at>recorded_at)
);
create table public.recovery_actions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  case_id uuid not null,
  actor_id uuid not null,
  policy_id uuid,
  case_version bigint not null,
  channel text not null check(channel in ('sms','whatsapp','email','call','visit')),
  purpose text not null check(purpose='repayment_reminder'),
  template text not null check(template ~ '^demo-v[1-9][0-9]{0,5}$'),
  decision text not null check(decision in ('ALLOW','DENY','REVIEW')),
  reason text not null,
  created_at timestamptz not null default clock_timestamp(),
  reserved_until timestamptz,
  dispatched_at timestamptz,
  unique(org_id,id),
  foreign key(org_id,case_id) references public.cases(org_id,id),
  foreign key(org_id,actor_id) references public.memberships(org_id,id),
  foreign key(org_id,policy_id) references public.policy_versions(org_id,id),
  check((decision='ALLOW')=(reserved_until is not null))
);
create index recovery_case_attempts on public.recovery_actions(org_id,case_id,created_at);
create index account_person on public.loan_accounts(org_id,borrower_id);
create table public.outbox_jobs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  action_id uuid not null,
  state text not null default 'pending' check(state in ('pending','simulated','blocked')),
  reason text,
  created_at timestamptz not null default clock_timestamp(),
  processed_at timestamptz,
  unique(org_id,action_id),
  foreign key(org_id,action_id) references public.recovery_actions(org_id,id)
);
create index outbox_pending on public.outbox_jobs(created_at,id) where state='pending';
create table public.operation_receipts (
  org_id uuid not null references public.organizations(id),
  operation_id uuid not null,
  actor_id uuid not null,
  action_id uuid not null,
  request_hash text not null,
  created_at timestamptz not null default now(),
  primary key(org_id,operation_id),
  foreign key(org_id,actor_id) references public.memberships(org_id,id),
  foreign key(org_id,action_id) references public.recovery_actions(org_id,id)
);
do $$
declare name text;
begin
  foreach name in array array['contact_preferences','recovery_actions','outbox_jobs','operation_receipts'] loop
    execute format('alter table public.%I enable row level security',name);
    execute format('revoke all on public.%I from public,anon,authenticated',name);
  end loop;
end $$;

create function riq_private.in_contact_window(cfg jsonb,t timestamptz) returns boolean
language sql stable set search_path='' as $$
  with local_time as (select t at time zone (cfg->>'timezone') as local)
  select extract(hour from local)*60+extract(minute from local)>=(cfg->>'start_minute')::int
     and extract(hour from local)*60+extract(minute from local)<(cfg->>'end_minute')::int from local_time;
$$;

-- The caller holds the organization's transaction lock for this evaluation and its write.
create function riq_private.evaluate_contact(target uuid, actor uuid, channel_key text, purpose_key text,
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
  elsif exists(select from public.case_inputs f where f.case_id=c.id and f.hold_reason is not null) then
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
        and ((j.state='pending' and r.reserved_until>t) or (j.state='simulated' and r.dispatched_at>cutoff));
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

create function public.request_recovery_action(p_case uuid,p_version bigint,p_operation uuid,p_channel text,
    p_purpose text,p_template text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  c public.cases;
  actor uuid;
  verdict record;
  previous public.operation_receipts;
  action public.recovery_actions;
  digest text;
  t timestamptz;
begin
  select * into c from public.cases where id=p_case;
  if not found or not riq_private.staff_case(p_case,array['l1','l2','agent']) then
    perform riq_private.record_denied(p_case,'recovery_action');
    return jsonb_build_object('decision','DENY','reason','permission_denied');
  end if;
  perform riq_private.lock_org(c.org_id);
  select * into strict c from public.cases where id=p_case for update;
  t := clock_timestamp();
  actor := riq_private.lock_case_member(p_case,auth.uid(),array['l1','l2','agent']);
  if actor is null then
    perform riq_private.record_denied(p_case,'recovery_action');
    return jsonb_build_object('decision','DENY','reason','permission_denied');
  end if;
  if p_operation is null or p_version is null or p_channel is null or p_template is null
    or p_purpose is distinct from 'repayment_reminder'
    or p_channel not in ('sms','whatsapp','email','call','visit')
    or p_template !~ '^demo-v[1-9][0-9]{0,5}$' then
    perform riq_private.audit(c.org_id,actor,c.id,null,'recovery_action','invalid_action');
    return jsonb_build_object('decision','DENY','reason','invalid_action');
  end if;
  digest := encode(sha256(convert_to(jsonb_build_array(p_case,p_version,p_channel,p_purpose,p_template)::text,'UTF8')),'hex');
  select * into previous from public.operation_receipts where org_id=c.org_id and operation_id=p_operation;
  if found then
    if previous.actor_id<>actor or previous.request_hash<>digest then
      perform riq_private.audit(c.org_id,actor,c.id,null,'recovery_action','operation_conflict');
      return jsonb_build_object('decision','DENY','reason','operation_conflict');
    end if;
    select * into strict action from public.recovery_actions where id=previous.action_id;
    return jsonb_build_object('decision',action.decision,'reason',action.reason,'action_id',action.id,'replay',true);
  end if;
  select * into strict verdict from riq_private.evaluate_contact(c.id,actor,p_channel,p_purpose,p_template,p_version,t);
  insert into public.recovery_actions(org_id,case_id,actor_id,policy_id,case_version,channel,purpose,template,decision,reason,reserved_until)
    values(c.org_id,c.id,actor,verdict.policy_id,p_version,p_channel,p_purpose,p_template,verdict.decision,
      verdict.reason,t+make_interval(mins=>verdict.reservation_minutes))
    returning * into action;
  insert into public.operation_receipts(org_id,operation_id,actor_id,action_id,request_hash)
    values(c.org_id,p_operation,actor,action.id,digest);
  if verdict.decision='ALLOW' then
    insert into public.outbox_jobs(org_id,action_id) values(c.org_id,action.id);
  elsif verdict.decision='REVIEW' then
    insert into public.work_items(org_id,case_id,reason) values(c.org_id,c.id,'contact_review') on conflict do nothing;
  end if;
  perform riq_private.audit(c.org_id,actor,c.id,action.policy_id,'recovery_action',action.decision||'/'||action.reason);
  return jsonb_build_object('decision',action.decision,'reason',action.reason,'action_id',action.id,'replay',false);
end $$;

-- Privileged local worker entry point. No provider configuration or delivery code.
create function riq_private.simulate_dispatch(p_job uuid) returns text
language plpgsql set search_path='' as $$
declare
  j public.outbox_jobs; a public.recovery_actions; verdict record;
  t timestamptz; state_value text := 'blocked'; why text; policy uuid;
begin
  select * into j from public.outbox_jobs where id=p_job;
  if not found then return 'missing'; end if;
  perform riq_private.lock_org(j.org_id);
  select * into strict j from public.outbox_jobs where id=p_job for update;
  if j.state<>'pending' then return j.state; end if;
  select * into strict a from public.recovery_actions where (org_id,id)=(j.org_id,j.action_id);
  t := clock_timestamp();
  if a.decision<>'ALLOW' or t>=a.reserved_until then
    why := 'reservation_expired'; policy := a.policy_id;
  else
    select * into strict verdict from riq_private.evaluate_contact(a.case_id,a.actor_id,a.channel,a.purpose,
      a.template,a.case_version,t,a.id);
    policy := verdict.policy_id;
    if verdict.decision<>'ALLOW' then why := verdict.reason;
    elsif policy is distinct from a.policy_id then why := 'policy_changed';
    else
      state_value := 'simulated'; why := 'simulated_only';
      update public.recovery_actions set dispatched_at=t where id=a.id;
    end if;
  end if;
  update public.outbox_jobs set state=state_value,reason=why,processed_at=t where id=j.id;
  perform riq_private.audit(a.org_id,a.actor_id,a.case_id,policy,'dispatch',state_value||'/'||why);
  return state_value;
end $$;

create function riq_private.visible_action(target uuid, actor uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select riq_private.staff_case(target,array['l1','l2'])
      or coalesce(riq_private.case_member(target,auth.uid(),array['agent'])=actor,false);
$$;
grant select on public.recovery_actions,public.outbox_jobs to authenticated;
create policy read_actions on public.recovery_actions for select using(riq_private.visible_action(case_id,actor_id));
create policy read_dispatch on public.outbox_jobs for select using(exists(
  select from public.recovery_actions r where (r.org_id,r.id)=(outbox_jobs.org_id,outbox_jobs.action_id)));

revoke all on function riq_private.in_contact_window(jsonb,timestamptz),
  riq_private.evaluate_contact(uuid,uuid,text,text,text,bigint,timestamptz,uuid),
  riq_private.simulate_dispatch(uuid),riq_private.visible_action(uuid,uuid) from public,anon,authenticated;
grant execute on function riq_private.visible_action(uuid,uuid) to authenticated;
revoke all on function public.request_recovery_action(uuid,bigint,uuid,text,text,text) from public,anon;
grant execute on function public.request_recovery_action(uuid,bigint,uuid,text,text,text) to authenticated;
