create schema if not exists riq_private;
revoke all on schema riq_private from public;
grant usage on schema riq_private to authenticated;
create function riq_private.touch_row() returns trigger language plpgsql set search_path='' as $$
begin
  new.updated_at = clock_timestamp();
  new.version = old.version + 1;
  return new;
end $$;

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  name text not null unique
);
alter table public.organizations enable row level security;
revoke all on public.organizations from public, anon, authenticated;
create trigger touch before update on public.organizations for each row execute function riq_private.touch_row();

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  code text not null,
  unique(org_id,code),
  unique(org_id,id)
);
alter table public.branches enable row level security;
revoke all on public.branches from public, anon, authenticated;
create trigger touch before update on public.branches for each row execute function riq_private.touch_row();

create table public.portfolios (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  code text not null,
  unique(org_id,code),
  unique(org_id,id)
);
alter table public.portfolios enable row level security;
revoke all on public.portfolios from public, anon, authenticated;
create trigger touch before update on public.portfolios for each row execute function riq_private.touch_row();

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  user_id uuid not null references auth.users(id),
  role text not null check(role in ('executive','l1','l2','agent','borrower')),
  active boolean not null default true,
  unique(org_id,user_id),
  unique(org_id,id)
);
alter table public.memberships enable row level security;
revoke all on public.memberships from public, anon, authenticated;
create trigger touch before update on public.memberships for each row execute function riq_private.touch_row();

create table public.membership_scopes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  membership_id uuid not null,
  branch_id uuid not null,
  portfolio_id uuid not null,
  unique(membership_id,branch_id,portfolio_id),
  unique(org_id,id),
  foreign key(org_id,membership_id) references public.memberships(org_id,id),
  foreign key(org_id,branch_id) references public.branches(org_id,id),
  foreign key(org_id,portfolio_id) references public.portfolios(org_id,id)
);
alter table public.membership_scopes enable row level security;
revoke all on public.membership_scopes from public, anon, authenticated;
create trigger touch before update on public.membership_scopes for each row execute function riq_private.touch_row();

create table public.agent_profiles (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  membership_id uuid not null unique,
  display_alias text not null,
  unique(org_id,id),
  foreign key(org_id,membership_id) references public.memberships(org_id,id)
);
alter table public.agent_profiles enable row level security;
revoke all on public.agent_profiles from public, anon, authenticated;
create trigger touch before update on public.agent_profiles for each row execute function riq_private.touch_row();

create table public.borrowers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  source_key text not null,
  portal_member_id uuid,
  unique(org_id,source_key),
  unique(org_id,portal_member_id),
  unique(org_id,id),
  foreign key(org_id,portal_member_id) references public.memberships(org_id,id)
);
alter table public.borrowers enable row level security;
revoke all on public.borrowers from public, anon, authenticated;
create trigger touch before update on public.borrowers for each row execute function riq_private.touch_row();

create table public.borrower_private (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  borrower_id uuid not null unique,
  encrypted_details bytea not null,
  unique(org_id,id),
  foreign key(org_id,borrower_id) references public.borrowers(org_id,id)
);
alter table public.borrower_private enable row level security;
revoke all on public.borrower_private from public, anon, authenticated;
create trigger touch before update on public.borrower_private for each row execute function riq_private.touch_row();

create table public.loan_accounts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  account_ref text not null,
  borrower_id uuid not null,
  branch_id uuid not null,
  portfolio_id uuid not null,
  dpd integer not null check(dpd>=0),
  opening_due_minor bigint not null check(opening_due_minor>0),
  currency text not null check(currency='INR'),
  source_version bigint not null check(source_version>0),
  unique(org_id,account_ref),
  unique(org_id,id),
  foreign key(org_id,branch_id) references public.branches(org_id,id),
  foreign key(org_id,portfolio_id) references public.portfolios(org_id,id),
  foreign key(org_id,borrower_id) references public.borrowers(org_id,id)
);
alter table public.loan_accounts enable row level security;
revoke all on public.loan_accounts from public, anon, authenticated;
create trigger touch before update on public.loan_accounts for each row execute function riq_private.touch_row();

create table public.cases (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  account_id uuid not null unique,
  assigned_member_id uuid,
  status text not null default 'open' check(status='open'),
  unique(org_id,id),
  foreign key(org_id,account_id) references public.loan_accounts(org_id,id),
  foreign key(org_id,assigned_member_id) references public.memberships(org_id,id)
);
alter table public.cases enable row level security;
revoke all on public.cases from public, anon, authenticated;
create trigger touch before update on public.cases for each row execute function riq_private.touch_row();

create table public.intake_batches (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  branch_id uuid not null,
  portfolio_id uuid not null,
  actor_id uuid not null,
  import_key uuid not null,
  file_digest text not null,
  request_digest text not null,
  summary jsonb not null default '{}',
  unique(org_id,import_key),
  unique(org_id,id),
  foreign key(org_id,branch_id) references public.branches(org_id,id),
  foreign key(org_id,portfolio_id) references public.portfolios(org_id,id),
  foreign key(org_id,actor_id) references public.memberships(org_id,id)
);
alter table public.intake_batches enable row level security;
revoke all on public.intake_batches from public, anon, authenticated;
create trigger touch before update on public.intake_batches for each row execute function riq_private.touch_row();

create table public.intake_rows (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  batch_id uuid not null,
  row_no integer not null,
  disposition text not null,
  case_id uuid,
  unique(batch_id,row_no),
  unique(org_id,id),
  foreign key(org_id,batch_id) references public.intake_batches(org_id,id),
  foreign key(org_id,case_id) references public.cases(org_id,id)
);
alter table public.intake_rows enable row level security;
revoke all on public.intake_rows from public, anon, authenticated;
create trigger touch before update on public.intake_rows for each row execute function riq_private.touch_row();

create table public.case_history (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  case_id uuid not null,
  event_type text not null,
  source_version bigint not null,
  unique(org_id,id),
  foreign key(org_id,case_id) references public.cases(org_id,id)
);
alter table public.case_history enable row level security;
revoke all on public.case_history from public, anon, authenticated;
create trigger touch before update on public.case_history for each row execute function riq_private.touch_row();

create index memberships_subject on public.memberships(user_id,org_id) where active;
create index accounts_scope on public.loan_accounts(org_id,branch_id,portfolio_id);
create index cases_agent on public.cases(org_id,assigned_member_id);
create index history_case on public.case_history(org_id,case_id,created_at);
create index batches_scope on public.intake_batches(org_id,branch_id,portfolio_id,created_at);

create function riq_private.staff_scope(o uuid,b uuid,p uuid,roles text[]) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select from public.memberships m join public.membership_scopes s on s.membership_id=m.id
    where m.org_id=o and m.user_id=auth.uid() and m.active and m.role=any(roles)
      and s.branch_id=b and s.portfolio_id=p)
$$;

create function riq_private.visible_case(target uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select from public.cases c join public.loan_accounts a on a.id=c.account_id
    join public.borrowers b on b.id=a.borrower_id
    join public.memberships m on m.org_id=c.org_id and m.user_id=auth.uid() and m.active
    where c.id=target and (
      riq_private.staff_scope(c.org_id,a.branch_id,a.portfolio_id,array['executive','l1','l2'])
      or (m.role='agent' and m.id=c.assigned_member_id)
      or (m.role='borrower' and m.id=b.portal_member_id)))
$$;

grant select on public.memberships, public.membership_scopes, public.organizations, public.branches,
  public.portfolios, public.cases, public.case_history, public.intake_batches, public.intake_rows to authenticated;
create policy own_membership on public.memberships for select using(user_id=auth.uid() and active);
create policy own_scopes on public.membership_scopes for select using(exists(select from public.memberships m where m.id=membership_id));
create policy own_org on public.organizations for select using(exists(select from public.memberships m where m.org_id=organizations.id));
create policy scoped_branches on public.branches for select using(exists(select from public.membership_scopes s where s.branch_id=branches.id));
create policy scoped_portfolios on public.portfolios for select using(exists(select from public.membership_scopes s where s.portfolio_id=portfolios.id));
create policy case_visibility on public.cases for select using(riq_private.visible_case(id));
create policy history_visibility on public.case_history for select using(riq_private.visible_case(case_id));
create policy intake_visibility on public.intake_batches for select using(riq_private.staff_scope(org_id,branch_id,portfolio_id,array['l1']));
create policy row_visibility on public.intake_rows for select using(exists(select from public.intake_batches b where b.id=batch_id));
grant select(id,org_id,dpd,opening_due_minor,currency,source_version) on public.loan_accounts to authenticated;
create policy account_visibility on public.loan_accounts for select using(exists(select from public.cases c where c.account_id=loan_accounts.id));
