create table public.policy_evaluations (
  org_id uuid not null references public.organizations(id),
  proposal_id uuid primary key,
  baseline_id uuid,
  actor_id uuid not null,
  summary jsonb not null,
  created_at timestamptz not null default clock_timestamp(),
  foreign key(org_id,proposal_id) references public.policy_versions(org_id,id),
  foreign key(org_id,baseline_id) references public.policy_versions(org_id,id),
  foreign key(org_id,actor_id) references public.memberships(org_id,id)
);
alter table public.policy_evaluations enable row level security;
revoke all on public.policy_evaluations from public,anon,authenticated;
grant select on public.policy_evaluations to authenticated;
create policy evaluations_scope on public.policy_evaluations for select
  using(exists(select from public.policy_versions v where v.id=proposal_id and v.org_id=policy_evaluations.org_id
    and riq_private.staff_scope(v.org_id,v.branch_id,v.portfolio_id,array['l1'])));

create function riq_private.score_candidate(facts jsonb,cfg jsonb) returns int
language sql immutable set search_path='' as $$
  select round(100*sum((cfg->'weights'->>k)::numeric*
    coalesce(case when facts->k->>'value' is not null
      then least(1,(facts->k->>'value')::numeric/(cfg->'maxima'->>k)::numeric) end,(cfg->>'neutral')::numeric))/sum((cfg->'weights'->>k)::numeric))::int
  from unnest(riq_private.algo_keys()) k;
$$;

create function public.evaluate_learning(p_org uuid,p_branch uuid,p_portfolio uuid,p_config jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare active public.policy_versions;
begin
  if not riq_private.staff_scope(p_org,p_branch,p_portfolio,array['l1']) then
    raise exception 'Learning permission denied' using errcode='42501';
  end if;
  if riq_private.valid_config(p_config) is distinct from true then
    raise exception 'Invalid candidate policy' using errcode='22023';
  end if;
  active := riq_private.effective_policy(p_org,p_branch,p_portfolio,statement_timestamp());
  if active.id is null then raise exception 'Baseline policy unavailable' using errcode='22023'; end if;
  return (
    with samples as (
      select c.id,c.confirmed_net_minor,s.score,riq_private.score_candidate(s.factors,p_config) candidate,
        exists(select from public.payment_postings post where post.org_id=p_org and post.case_id=c.id) observed
      from public.cases c join public.loan_accounts a on (a.org_id,a.id)=(c.org_id,c.account_id)
      join lateral (select r.score,r.factors from public.risk_scores r
        where (r.org_id,r.case_id,r.policy_id,r.source_version)=(c.org_id,c.id,active.id,a.source_version)
        order by r.scored_at desc,r.id limit 1) s on true
      where (a.org_id,a.branch_id,a.portfolio_id)=(p_org,p_branch,p_portfolio)
      order by c.id limit 1000
    )
    select jsonb_build_object('mode','retrospective_local','base_policy_id',active.id,
      'sample_size',count(*),'baseline_mean',round(avg(score),2),'candidate_mean',round(avg(candidate),2),
      'changed_priority',count(*) filter(where score<>candidate),'posted_sample',count(*) filter(where observed),
      'baseline_posted_mean',round(avg(score) filter(where observed and confirmed_net_minor>0),2),
      'candidate_posted_mean',round(avg(candidate) filter(where observed and confirmed_net_minor>0),2),
      'evaluation_at',statement_timestamp(),'sample_hash',encode(sha256(convert_to(
        coalesce(jsonb_agg(jsonb_build_array(id,score,candidate,confirmed_net_minor,observed) order by id),'[]'::jsonb)::text,
        'UTF8')),'hex')) from samples
  );
end $$;

create function public.propose_learning(p_org uuid,p_branch uuid,p_portfolio uuid,p_config jsonb,p_expires timestamptz)
returns uuid language plpgsql security definer set search_path='' as $$
declare evidence jsonb; proposed uuid;
begin
  perform riq_private.lock_org(p_org);
  evidence := public.evaluate_learning(p_org,p_branch,p_portfolio,p_config);
  proposed := public.propose_policy(p_org,p_branch,p_portfolio,p_config,p_expires);
  insert into public.policy_evaluations(org_id,proposal_id,baseline_id,actor_id,summary)
    select p.org_id,p.id,p.base_id,p.proposed_by,evidence from public.policy_versions p where id=proposed;
  return proposed;
end $$;

create function public.propose_rollback(p_version uuid,p_expires timestamptz)
returns uuid language plpgsql security definer set search_path='' as $$
declare v public.policy_versions; proposed uuid; actor uuid;
begin
  select * into v from public.policy_versions where id=p_version and state='superseded';
  if not found or not riq_private.staff_scope(v.org_id,v.branch_id,v.portfolio_id,array['l1']) then
    raise exception 'Rollback permission denied' using errcode='42501';
  end if;
  proposed := public.propose_policy(v.org_id,v.branch_id,v.portfolio_id,v.config,p_expires);
  select proposed_by into strict actor from public.policy_versions where id=proposed;
  perform riq_private.audit(v.org_id,actor,null,proposed,'policy_rollback','proposed');
  return proposed;
end $$;

create function public.compare_audit_checkpoint(p_org uuid,p_seq bigint,p_hash text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare current_state jsonb; matched boolean;
begin
  current_state := public.verify_audit(p_org);
  matched := coalesce(p_seq>=0 and p_hash ~ '^[0-9a-f]{64}$' and
    case when p_seq=0 then p_hash=repeat('0',64)
      else exists(select from public.audit_events e where (e.org_id,e.seq,e.hash)=(p_org,p_seq,p_hash)) end,false);
  return jsonb_build_object('chain',current_state,'checkpoint_sequence',p_seq,'prefix_matches',matched,
    'mode','database_prefix_comparison');
end $$;

revoke all on function riq_private.score_candidate(jsonb,jsonb) from public,anon,authenticated;
revoke all on function public.evaluate_learning(uuid,uuid,uuid,jsonb),public.propose_learning(uuid,uuid,uuid,jsonb,timestamptz),
  public.propose_rollback(uuid,timestamptz),public.compare_audit_checkpoint(uuid,bigint,text) from public,anon;
grant execute on function public.evaluate_learning(uuid,uuid,uuid,jsonb),public.propose_learning(uuid,uuid,uuid,jsonb,timestamptz),
  public.propose_rollback(uuid,timestamptz),public.compare_audit_checkpoint(uuid,bigint,text) to authenticated;
