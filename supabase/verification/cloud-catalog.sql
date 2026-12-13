-- Compare these results on the tested local stack and approved hosted project.
-- Structural hashes cover application objects and expose no row values or function bodies.
with relations as (
  select c.oid, n.nspname as schema_name, c.relname as relation_name,
    c.relkind, c.relrowsecurity, c.relforcerowsecurity, c.reloptions
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('public', 'riq_private') and c.relkind in ('r', 'p', 'v', 'm')
), routines as (
  select p.oid, n.nspname as schema_name, p.proname, p.prosecdef, p.proconfig,
    oidvectortypes(p.proargtypes) as signature
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'riq_private') and p.prokind in ('f', 'p')
), publications as (
  select pubinsert, pubupdate, pubdelete, pubtruncate
  from pg_publication where pubname = 'supabase_realtime'
)
select jsonb_build_object(
  'public_tables', (select count(*) from relations where schema_name='public' and relkind in ('r','p')),
  'public_rls_tables', (select count(*) from relations where schema_name='public' and relkind in ('r','p') and relrowsecurity),
  'public_policies', (select count(*) from pg_policies where schemaname='public'),
  'security_invoker_public_views', (select count(*) from relations where schema_name='public' and relkind='v' and 'security_invoker=true'=any(reloptions)),
  'public_security_definer_routines', (select count(*) from routines where schema_name='public' and prosecdef),
  'public_routines_callable_by_anon', (select count(*) from routines where schema_name='public' and has_function_privilege('anon', oid, 'EXECUTE')),
  'definers_without_pinned_search_path', (
    select count(*) from routines r where r.prosecdef and not exists (
      select from unnest(r.proconfig) setting where setting like 'search_path=%'
    )
  ),
  'direct_auth_writes', (
    select count(*) from relations r where r.schema_name='public' and
      has_table_privilege('authenticated', r.oid, 'INSERT,UPDATE,DELETE,TRUNCATE')
  ),
  'realtime_tables', (
    select coalesce(jsonb_agg(schemaname || '.' || tablename order by schemaname, tablename), '[]'::jsonb)
    from pg_publication_tables where pubname='supabase_realtime'
  ),
  'realtime_events', (select to_jsonb(p) from publications p),
  'columns', (
    select md5(jsonb_agg(jsonb_build_array(r.schema_name, r.relation_name, a.attname,
      format_type(a.atttypid, a.atttypmod), a.attnotnull, a.attidentity, a.attgenerated,
      pg_get_expr(d.adbin, d.adrelid)) order by r.schema_name, r.relation_name, a.attnum)::text)
    from relations r join pg_attribute a on a.attrelid=r.oid and a.attnum>0 and not a.attisdropped
    left join pg_attrdef d on (d.adrelid, d.adnum)=(a.attrelid, a.attnum)
  ),
  'constraints', (
    select md5(jsonb_agg(jsonb_build_array(r.schema_name, r.relation_name, c.conname,
      pg_get_constraintdef(c.oid)) order by r.schema_name, r.relation_name, c.conname)::text)
    from relations r join pg_constraint c on c.conrelid=r.oid
  ),
  'indexes', (
    select md5(jsonb_agg(jsonb_build_array(schemaname, tablename, indexname, indexdef)
      order by schemaname, tablename, indexname)::text)
    from pg_indexes where schemaname in ('public', 'riq_private')
  ),
  'policies', (
    select md5(jsonb_agg(to_jsonb(p) order by p.schemaname, p.tablename, p.policyname)::text)
    from pg_policies p where schemaname in ('public', 'riq_private')
  ),
  'triggers', (
    select md5(jsonb_agg(jsonb_build_array(r.schema_name, r.relation_name, t.tgname,
      t.tgenabled, pg_get_triggerdef(t.oid)) order by r.schema_name, r.relation_name, t.tgname)::text)
    from relations r join pg_trigger t on t.tgrelid=r.oid where not t.tgisinternal
  ),
  'routine_definitions', (
    select md5(jsonb_agg(jsonb_build_array(r.schema_name, r.proname, r.signature, replace(pg_get_functiondef(r.oid), chr(13), ''))
      order by r.schema_name, r.proname, r.signature)::text)
    from routines r
  ),
  'view_definitions', (
    select md5(jsonb_agg(jsonb_build_array(r.schema_name, r.relation_name, r.reloptions, pg_get_viewdef(r.oid))
      order by r.schema_name, r.relation_name)::text)
    from relations r where r.relkind in ('v','m')
  )
) as catalog;
