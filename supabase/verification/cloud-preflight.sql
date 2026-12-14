-- Run with supabase db query --read-only. Return metadata, never row contents.
with app_tables as (
  select n.nspname as schema_name, c.relname as table_name, c.relrowsecurity as rls,
    case when has_table_privilege(c.oid, 'SELECT') then
      ((xpath('/table/row/present/text()', query_to_xml(
        format('select exists (select 1 from %I.%I) as present', n.nspname, c.relname),
        false, false, ''
      )))[1])::text::boolean
    end as has_rows
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where c.relkind in ('r', 'p', 'f')
    and n.nspname !~ '^pg_'
    and n.nspname not in (
      'information_schema', 'auth', 'storage', 'realtime', '_realtime', '_analytics',
      'extensions', 'graphql', 'graphql_public', 'vault', 'net', 'cron', 'pgbouncer',
      'supabase_functions', 'supabase_migrations', '_supabase'
    )
), migration_history as (
  select case
    when to_regclass('supabase_migrations.schema_migrations') is not null then
      xpath('/table/row/version/text()', query_to_xml(
        'select version from supabase_migrations.schema_migrations order by version',
        false, false, ''
      ))::text[]
    else array[]::text[]
  end as versions
), identities as (
  select count(*) as total,
    count(*) filter (
      where email is null or not (lower(email) ~ '^(cedar|lotus)\.(executive|l1|l1peer|l1second|l2|agent|agent2|borrower|borrower2)@example\.test$')
    ) as outside_seed
  from auth.users
)
select jsonb_build_object(
  'postgres_version', current_setting('server_version_num'),
  'versions', (select versions from migration_history),
  'auth_user_count', (select total from identities),
  'auth_users_outside_seed', (select outside_seed from identities),
  'storage_object_count', case
    when to_regclass('storage.objects') is not null then
      ((xpath('/table/row/total/text()', query_to_xml(
        'select count(*) as total from storage.objects', false, false, ''
      )))[1])::text::bigint
  end,
  'application_tables', coalesce((
    select jsonb_agg(to_jsonb(t) order by t.schema_name, t.table_name)
    from app_tables t
  ), '[]'::jsonb)
) as inventory;
