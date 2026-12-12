alter table public.activities add unique(org_id,case_id,id);
create table public.hardship_requests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  case_id uuid not null,
  filed_by uuid not null,
  op uuid not null,
  original_words text not null check(char_length(original_words) between 1 and 2000),
  language text not null check(language in ('en','hi','mr','other')),
  circumstance text not null check(circumstance in ('income_timing','income_loss','unexpected_expense','other')),
  suggested_option text not null,
  approved_option text,
  reviewer uuid,
  state text not null default 'pending' check(state in ('pending','approved','declined')),
  submitted_at timestamptz not null default clock_timestamp(),
  reviewed_at timestamptz,
  unique(org_id,filed_by,op),
  foreign key(org_id,case_id) references public.cases(org_id,id),
  foreign key(org_id,filed_by) references public.memberships(org_id,id),
  foreign key(org_id,reviewer) references public.memberships(org_id,id),
  check((state='approved')=(approved_option is not null)),
  check((state='pending')=(reviewer is null and reviewed_at is null)),
  check(reviewer is distinct from filed_by)
);
create index hardship_case on public.hardship_requests(org_id,case_id,submitted_at desc);
create unique index hardship_open on public.hardship_requests(org_id,case_id) where state='pending';

create table public.borrower_geo (
  org_id uuid not null references public.organizations(id),
  borrower_id uuid not null,
  state_name text not null check(length(trim(state_name)) between 1 and 80),
  city_name text not null check(length(trim(city_name)) between 1 and 80),
  sentiment_permitted boolean not null default false,
  verified_at timestamptz not null default clock_timestamp(),
  primary key(org_id,borrower_id),
  foreign key(org_id,borrower_id) references public.borrowers(org_id,id)
);
create table public.note_reviews (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  case_id uuid not null,
  activity_id uuid not null,
  reviewer uuid not null,
  label text not null check(label in ('positive','negative','neutral','mixed','unknown')),
  reviewed_at timestamptz not null default clock_timestamp(),
  foreign key(org_id,case_id,activity_id) references public.activities(org_id,case_id,id),
  foreign key(org_id,reviewer) references public.memberships(org_id,id)
);
create index note_review_case on public.note_reviews(org_id,case_id,reviewed_at desc);

create function public.file_support_request(p_case uuid,p_op uuid,p_language text,p_words text,p_circumstance text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.cases; actor uuid; selected_option text; existing public.hardship_requests; inserted uuid;
begin
  select * into c from public.cases where id=p_case;
  if not found or not riq_private.delivery_member(p_case) then return '{"outcome":"permission_denied"}'::jsonb; end if;
  perform riq_private.lock_org(c.org_id);
  actor := riq_private.lock_delivery_member(c.id);
  if actor is null then return '{"outcome":"permission_denied"}'::jsonb; end if;
  if p_op is null or coalesce(char_length(trim(p_words)),0) not between 1 and 2000 or
    coalesce(p_language,'') not in ('en','hi','mr','other') or
    coalesce(p_circumstance,'') not in ('income_timing','income_loss','unexpected_expense','other') then
    return '{"outcome":"invalid_request"}'::jsonb;
  end if;
  select * into existing from public.hardship_requests where (org_id,filed_by,op)=(c.org_id,actor,p_op);
  if found then
    if (existing.case_id,existing.language,existing.original_words,existing.circumstance)
      is distinct from (p_case,p_language,p_words,p_circumstance) then return '{"outcome":"operation_conflict"}'::jsonb; end if;
    return jsonb_build_object('outcome','pending_review','id',existing.id,'replay',true);
  end if;
  if exists(select from public.hardship_requests where case_id=c.id and state='pending') then return '{"outcome":"already_pending"}'::jsonb; end if;
  selected_option := case p_circumstance when 'income_timing' then 'request_date_discussion'
    when 'income_loss' then 'request_assistance_review' when 'unexpected_expense' then 'request_affordability_review'
    else 'request_manager_callback' end;
  insert into public.hardship_requests(org_id,case_id,filed_by,op,original_words,language,circumstance,suggested_option)
    values(c.org_id,c.id,actor,p_op,p_words,p_language,p_circumstance,selected_option) returning id into inserted;
  perform riq_private.audit(c.org_id,actor,c.id,null,'support_request','pending_review');
  return jsonb_build_object('outcome','pending_review','id',inserted,'replay',false);
end $$;

create function public.review_support_request(p_id uuid,p_approve boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare h public.hardship_requests; actor uuid; decision text;
begin
  select * into h from public.hardship_requests where id=p_id;
  if not found or not riq_private.staff_case(h.case_id,array['l1','l2']) then return '{"outcome":"permission_denied"}'::jsonb; end if;
  perform riq_private.lock_org(h.org_id);
  select * into strict h from public.hardship_requests where id=p_id for update;
  actor := riq_private.lock_case_member(h.case_id,auth.uid(),array['l1','l2']);
  if actor is null then return '{"outcome":"permission_denied"}'::jsonb; end if;
  if h.filed_by=actor then return '{"outcome":"independent_review_required"}'::jsonb; end if;
  if h.state<>'pending' then return '{"outcome":"already_reviewed"}'::jsonb; end if;
  if p_approve is null then return '{"outcome":"invalid_review"}'::jsonb; end if;
  decision := case when p_approve then 'approved' else 'declined' end;
  update public.hardship_requests set state=decision,reviewer=actor,reviewed_at=clock_timestamp(),
    approved_option=case when p_approve then suggested_option else null end where id=h.id;
  perform riq_private.audit(h.org_id,actor,h.case_id,null,'support_review',decision);
  return jsonb_build_object('outcome',decision);
end $$;

create function public.support_status(p_case uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not riq_private.delivery_member(p_case) then raise exception 'Support permission denied' using errcode='42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id',h.id,'state',h.state,'approved_option',h.approved_option,
    'submitted_at',h.submitted_at,'original_words',h.original_words,'language',h.language) order by h.submitted_at desc),'[]'::jsonb)
    from (select * from public.hardship_requests where case_id=p_case order by submitted_at desc limit 20) h);
end $$;

create function public.review_repayment_mood(p_activity uuid,p_label text) returns uuid
language plpgsql security definer set search_path='' as $$
declare a public.activities; actor uuid; output uuid;
begin
  select * into a from public.activities where id=p_activity;
  if not found or not riq_private.staff_case(a.case_id,array['l1','l2']) then raise exception 'Review permission denied' using errcode='42501'; end if;
  perform riq_private.lock_org(a.org_id);
  actor := riq_private.lock_case_member(a.case_id,auth.uid(),array['l1','l2']);
  if actor is null then raise exception 'Review permission denied' using errcode='42501'; end if;
  if a.kind<>'note' or coalesce(p_label,'') not in ('positive','negative','neutral','mixed','unknown') then
    raise exception 'Only accepted notes can be reviewed for repayment mood' using errcode='22023';
  end if;
  if not exists(select from public.cases c join public.loan_accounts l on l.id=c.account_id
    join public.borrower_geo g on (g.org_id,g.borrower_id)=(l.org_id,l.borrower_id) where c.id=a.case_id and g.sentiment_permitted)
    then raise exception 'Mood or geography evidence unavailable' using errcode='22023'; end if;
  insert into public.note_reviews(org_id,case_id,activity_id,reviewer,label)
    values(a.org_id,a.case_id,a.id,actor,p_label) returning id into output;
  perform riq_private.audit(a.org_id,actor,a.case_id,null,'mood_review','human_reviewed');
  return output;
end $$;

create function public.regional_mood(p_org uuid,p_days integer default 30) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select from public.memberships m join public.membership_scopes s on (m.org_id,m.id)=(s.org_id,s.membership_id)
    where m.org_id=p_org and m.user_id=auth.uid() and m.active and m.role in ('executive','l1','l2')) then
    raise exception 'Sentiment permission denied' using errcode='42501';
  end if;
  if p_days is null or p_days not between 1 and 90 then raise exception 'Select a 1–90 day window' using errcode='22023'; end if;
  return (
    with cohort as (
      select distinct l.borrower_id,g.city_name,g.state_name
      from public.loan_accounts l join public.borrower_geo g on (g.org_id,g.borrower_id)=(l.org_id,l.borrower_id)
      where l.org_id=p_org and g.sentiment_permitted and riq_private.staff_scope(l.org_id,l.branch_id,l.portfolio_id,array['executive','l1','l2'])
    ), latest as (
      select distinct on(l.borrower_id) l.borrower_id,r.label
      from public.note_reviews r
      join public.activities e on (e.org_id,e.case_id,e.id)=(r.org_id,r.case_id,r.activity_id)
      join public.cases c on (c.org_id,c.id)=(r.org_id,r.case_id)
      join public.loan_accounts l on (l.org_id,l.id)=(c.org_id,c.account_id)
      where r.org_id=p_org and e.observed_at>statement_timestamp()-make_interval(days=>p_days)
        and riq_private.staff_scope(l.org_id,l.branch_id,l.portfolio_id,array['executive','l1','l2'])
      order by l.borrower_id,e.observed_at desc,r.reviewed_at desc,r.id
    ), rollup as (
      select b.state_name,b.city_name,count(*) as available,count(q.label) filter(where q.label<>'unknown') as reviewed,
        count(*) filter(where q.label='positive') as positive,count(*) filter(where q.label='negative') as negative
      from cohort b left join latest q using(borrower_id)
      group by grouping sets ((b.state_name),(b.state_name,b.city_name))
    )
    select coalesce(jsonb_agg(jsonb_build_object('state',state_name,'city',city_name,
      'eligible',case when available>=3 then available end,'reviewed',case when reviewed>=3 then reviewed end,
      'coverage_pct',case when available>=3 and reviewed>=3 then round(100.0*reviewed/available,1) end,
      'mood',case when reviewed<3 then 'insufficient_data'
        when 2*positive>reviewed then 'positive' when 2*negative>reviewed then 'negative' else 'mixed_or_neutral' end)
      order by state_name,city_name nulls first),'[]'::jsonb) from rollup where available>=3
  );
end $$;

create function public.individual_mood(p_case uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not riq_private.staff_case(p_case,array['l1','l2']) then raise exception 'Review permission denied' using errcode='42501'; end if;
  return coalesce((select jsonb_build_object('label',r.label,'reviewed_at',r.reviewed_at)
    from public.note_reviews r join public.activities e on (e.org_id,e.case_id,e.id)=(r.org_id,r.case_id,r.activity_id)
    join public.cases c on (c.org_id,c.id)=(r.org_id,r.case_id) join public.loan_accounts l on (l.org_id,l.id)=(c.org_id,c.account_id)
    join public.borrower_geo geo on (geo.org_id,geo.borrower_id)=(l.org_id,l.borrower_id)
    where (l.org_id,l.borrower_id)=(select source.org_id,source.borrower_id from public.cases target
      join public.loan_accounts source on (target.org_id,target.account_id)=(source.org_id,source.id) where target.id=p_case)
      and riq_private.staff_scope(l.org_id,l.branch_id,l.portfolio_id,array['l1','l2'])
      and geo.sentiment_permitted and e.observed_at>statement_timestamp()-interval '30 days'
    order by e.observed_at desc,r.reviewed_at desc,r.id limit 1),'{"label":"insufficient_data"}'::jsonb);
end $$;

alter table public.hardship_requests enable row level security;
alter table public.borrower_geo enable row level security;
alter table public.note_reviews enable row level security;
revoke all on public.hardship_requests,public.borrower_geo,public.note_reviews from public,anon,authenticated;
grant select on public.hardship_requests to authenticated;
create policy staff_support on public.hardship_requests for select using(riq_private.staff_case(case_id,array['l1','l2']));
revoke all on function public.file_support_request(uuid,uuid,text,text,text),public.review_support_request(uuid,boolean),
  public.support_status(uuid),public.review_repayment_mood(uuid,text),public.regional_mood(uuid,integer),public.individual_mood(uuid)
  from public,anon;
grant execute on function public.file_support_request(uuid,uuid,text,text,text),public.review_support_request(uuid,boolean),
  public.support_status(uuid),public.review_repayment_mood(uuid,text),public.regional_mood(uuid,integer),public.individual_mood(uuid) to authenticated;
