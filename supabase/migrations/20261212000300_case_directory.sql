create view public.case_directory with (security_invoker=true) as
select c.id,c.org_id,c.created_at,c.status,a.dpd,a.opening_due_minor,a.currency,a.source_version
from public.cases c join public.loan_accounts a on a.id=c.account_id;
revoke all on public.case_directory from public,anon,authenticated;
grant select on public.case_directory to authenticated;
