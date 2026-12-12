-- Only scoped invalidation hints are published. PostgreSQL Changes does not
-- apply row visibility to DELETE messages.
alter publication supabase_realtime set (publish = 'insert,update');

-- Provider references and queue claims are operational secrets.
revoke select on public.outbox_jobs from authenticated;
grant select(id,org_id,action_id,state,reason,created_at,processed_at,transport,delivery_status)
  on public.outbox_jobs to authenticated;
revoke select on public.gateway_checkouts from authenticated;
drop policy scoped_checkout on public.gateway_checkouts;

create or replace function public.demo_checkpoint_head(p_org uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('organization',o.id,'sequence',coalesce(h.seq,0)::text,
    'hash',coalesce(h.hash,repeat('0',64)),'verified',riq_private.verify_chain(o.id)->'valid',
    'at',statement_timestamp())
  from public.organizations o left join public.audit_heads h on h.org_id=o.id where o.id=p_org;
$$;
