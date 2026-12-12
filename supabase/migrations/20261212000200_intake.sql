-- The authenticated REST RPC is the sole application writer for intake.
create function public.import_cases(
  p_org uuid, p_branch uuid, p_portfolio uuid, p_key uuid, p_file_digest text, p_rows jsonb
) returns uuid language plpgsql security definer set search_path='' as $$
declare
  actor uuid;
  batch public.intake_batches;
  account public.loan_accounts;
  item jsonb;
  position integer := 0;
  account_key text;
  person_key text;
  person uuid;
  target uuid;
  days integer;
  amount bigint;
  revision bigint;
  outcome text;
  digest text;
begin
  if not riq_private.staff_scope(p_org,p_branch,p_portfolio,array['l1']) then
    raise exception 'Intake permission denied' using errcode='42501';
  end if;
  select id into actor from public.memberships where org_id=p_org and user_id=auth.uid() and active and role='l1' for share;
  if not found then raise exception 'Membership revoked' using errcode='42501'; end if;
  perform 1 from public.membership_scopes where membership_id=actor and branch_id=p_branch and portfolio_id=p_portfolio for share;
  if not found then raise exception 'Scope revoked' using errcode='42501'; end if;
  if p_key is null or p_file_digest is null or p_file_digest !~ '^[0-9a-f]{64}$'
     or jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'Invalid import envelope'; end if;
  if jsonb_array_length(p_rows) not between 1 and 500 or octet_length(p_rows::text)>1000000 then
    raise exception 'Import requires 1 to 500 rows within 1 MB';
  end if;
  digest := encode(sha256(convert_to(jsonb_build_array(p_branch,p_portfolio,p_file_digest,p_rows)::text,'UTF8')),'hex');
  -- Bounded branch-pilot imports serialize per tenant. Different tenants can import concurrently.
  perform pg_advisory_xact_lock(hashtextextended(p_org::text,0));
  select * into batch from public.intake_batches where org_id=p_org and import_key=p_key;
  if found then
    if batch.request_digest<>digest or batch.actor_id<>actor then raise exception 'Import key conflict' using errcode='23505'; end if;
    return batch.id;
  end if;
  insert into public.intake_batches(org_id,actor_id,branch_id,portfolio_id,import_key,file_digest,request_digest)
    values(p_org,actor,p_branch,p_portfolio,p_key,p_file_digest,digest) returning * into batch;
  for item in select value from jsonb_array_elements(p_rows) loop
    position := position+1;
    target := null;
    account_key := upper(trim(item->>'account_ref'));
    person_key := upper(trim(item->>'borrower_ref'));
    if jsonb_typeof(item)<>'object' or coalesce(account_key,'') !~ '^[A-Z0-9_-]{1,64}$'
       or coalesce(person_key,'') !~ '^[A-Z0-9_-]{1,64}$'
       or coalesce(item->>'dpd','') !~ '^[1-9][0-9]{0,4}$'
       or coalesce(item->>'opening_due_minor','') !~ '^[1-9][0-9]{0,14}$'
       or coalesce(item->>'source_version','') !~ '^[1-9][0-9]{0,14}$'
       or item->>'currency' is distinct from 'INR' then
      outcome := 'invalid_fields';
    else
      days := (item->>'dpd')::integer;
      amount := (item->>'opening_due_minor')::bigint;
      revision := (item->>'source_version')::bigint;
      select * into account from public.loan_accounts where org_id=p_org and account_ref=account_key for update;
      if not found then
        insert into public.borrowers(org_id,source_key) values(p_org,person_key)
          on conflict(org_id,source_key) do nothing;
        select id into strict person from public.borrowers where org_id=p_org and source_key=person_key;
        insert into public.loan_accounts(org_id,account_ref,borrower_id,branch_id,portfolio_id,dpd,opening_due_minor,currency,source_version)
          values(p_org,account_key,person,p_branch,p_portfolio,days,amount,'INR',revision) returning * into account;
        insert into public.cases(org_id,account_id) values(p_org,account.id) returning id into target;
        outcome := 'created';
      elsif account.branch_id<>p_branch or account.portfolio_id<>p_portfolio then
        outcome := 'scope_conflict';
      else
        select id into strict target from public.cases where account_id=account.id;
        if account.borrower_id is distinct from (select id from public.borrowers where org_id=p_org and source_key=person_key)
           or amount<>account.opening_due_minor then outcome := 'identity_or_balance_conflict';
        elsif revision<account.source_version then outcome := 'stale';
        elsif revision=account.source_version then
          outcome := case when days=account.dpd then 'duplicate' else 'version_conflict' end;
        else
          update public.loan_accounts set dpd=days, source_version=revision where id=account.id;
          outcome := 'updated';
        end if;
      end if;
      if outcome in ('created','updated') then
        insert into public.case_history(org_id,case_id,event_type,source_version) values(p_org,target,outcome,revision);
      end if;
    end if;
    insert into public.intake_rows(org_id,batch_id,row_no,disposition,case_id) values(p_org,batch.id,position,outcome,target);
  end loop;
  update public.intake_batches set summary=(select jsonb_object_agg(disposition,n) from
    (select disposition,count(*) n from public.intake_rows where batch_id=batch.id group by disposition) counts)
    where id=batch.id;
  return batch.id;
end $$;
revoke all on function public.import_cases(uuid,uuid,uuid,uuid,text,jsonb) from public,anon;
grant execute on function public.import_cases(uuid,uuid,uuid,uuid,text,jsonb) to authenticated;
