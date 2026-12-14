# Recovery algorithms

## Phase 8 rehearsal algorithms

The Twin snapshots up to 500 priority-ranked open cases in an authorized branch and portfolio. It evaluates current channel permissions and holds, selects one eligible account per borrower, checks field eligibility and freezes balances and allowed lanes. Each strategy uses 25 deterministic trials with a common draw for a case and seed. Field effort is limited by daily effort assumptions times the horizon. Modeled recovery is bounded by remaining due and the configured recovery fraction. The displayed range reports the observed minimum and maximum of the 25 synthetic trials.

Support maps a disclosed circumstance to a proposed discussion or review. A different scoped manager must approve publication. Pending support contributes a hold, with no change to numerical priority. Mood uses human-reviewed original-language notes and separate opted-in geography. Select the latest authorized note per borrower before aggregating, recompute state totals from people and suppress cells with fewer than three eligible people. Three reviewed samples are required before showing a predominant mood.

Learning evaluates candidate weights on a bounded snapshot of previously accepted factors and shows priority changes and verified posting coverage. It records the input digest and evidence with a proposal. Independent approval and stale-base checks use the existing version controls. A rollback proposes a new version containing an earlier approved configuration.

## Phase 7 settlement and operational metrics

Only a verified sandbox capture adds a credit, and both provider event and financial identities are deduplicated. A valid refund references one positive posting and cumulative refunds cannot exceed it. Net collected equals credits less refunds. Remaining balance is opening due less net collected. The case is paid at a zero balance supported by verified postings. Invalid, expired or mismatched signed events make no financial change.

Promise reconciliation uses the signed effective time, one promise window per capture and linked adjustments. A late-delivered capture can satisfy a promise if it was effective within the original window. Refunds may move a fulfilled promise back to partial or broken. Confirmed net balance and known broken promises feed the next risk assessment.

The amount-based collection rate divides scoped net collections by the cohort's opening due. Cost per recovered case divides recorded costs by fully settled cases and shows unavailable when the denominator or cost evidence is absent. Ageing counts open cases by DPD. Agent rankings use counts of accepted calls, visits and notes with dense ties. Agent self-view shows own contributions and workload without a cohort rank.

## Phase 6 replay and review

Accepted field operations bind the original operation UUID to a digest of the case, assignment lease, original language and observed values. Replay checks the current subject and assignment before retrieving a receipt. A stale case, expired lease or revoked permission leaves the server unchanged. Date-only promises resolve to the last microsecond of the selected local date under the effective policy timezone. An overdue unfulfilled promise creates one work item, routed to an authorized L2 or L1 fallback. Disputes are routed independently and preserve unrelated holds when resolved.

## Phase 5 implementation

### Scoring and classification

The effective branch/portfolio policy supplies a positive denominator and six nonnegative weights. For factor \(i\), use \(x_i=\min(1,v_i/m_i)\) for an available value and the configured neutral value for unavailable or stale evidence. The integer priority score is \(\operatorname{round}(100\sum w_i x_i / \sum w_i)\). Each assessment records raw value where available, normalized value, weight, points and signed points relative to neutral. Values are nonnegative by intake and trusted evidence constraints. The score estimates recovery priority. It has no calibration as a probability of default.

| Factor in the synthetic policy | Weight | Maximum |
| --- | --- | --- |
| DPD | 60 | 90 days |
| Missed EMI count | 15 | 4 |
| Eligible overdue amount | 10 | 250,000 minor units |
| Verified repayment gap | 5 | 1 |
| Failed promises | 5 | 3 |
| Approved verified behavior | 5 | 1 |

The synthetic policy uses neutral 0.5, medium from 40 and high from 65. The lanes are digital, manager review and field for low, medium and high respectively. Holds and unavailable mandatory DPD route to review. Hardship, identity and location never add risk points. Default uses a separately configured inclusive count and amount comparison with count, amount, either and both modes. The demo uses either three missed EMIs or 150,000 minor units. When the available evidence cannot determine the expression, classification is unknown.

Intake, trusted evidence edits and policy activation trigger assessments in PostgreSQL. The opening due amount is the available overdue amount during Phase 5. The seed supplies synthetic missed-EMI facts for the demo and leaves verified repayment, promise and behavior measures empty. Trusted evidence uses its recorded measurement time and the policy's freshness bound. The current projection hides scores under expired or superseded policies. History remains available. Older evidence is reevaluated on the next scoring trigger. Queue order is score descending, DPD descending and case UUID ascending.

### Allocation

Filter first by open field lane, current policy, no hold, fresh PIN evidence, exact branch/portfolio grant, active agent membership, PIN coverage, current shift, specified language and skills, DPD range, risk ceiling and remaining capacity. Rank by configured weights for coarse authorized proximity, fit around the midpoint of the agent's DPD range, verified performance, and free capacity fraction. The demo weights are 20, 25, 15 and 40. Missing location and performance each contribute 0.5. When provided, a current coarse cell match contributes 1 and a mismatch 0. Verified performance uses \((nP+0.5k)/(n+k)\), with sample size \(n\) and prior weight \(k\). Ties use remaining effort descending then agent UUID ascending. The selected asset-free demo uses effort points and does not request GPS. An L1 override can select a qualified candidate with a reason. Assignment rechecks the current version, policy, candidate and capacity under the organization transaction lock. An empty recommendation creates one open work item.

### Firewall and audit

The synthetic reminder policy uses an inclusive local start minute and exclusive end minute, one cap per channel and another across channels within a rolling window. A borrower-level sum includes active reservations and dispatches across their loans. Every accepted action request records an operation UUID, canonical request hash, decision and reason. An allowed request reserves capacity and creates a job in the same transaction. The worker checks the original policy, role, assignment, case version, expiry, consent, template, hold, window and cap again before recording a simulated result. A changed policy invalidates the reservation.

The audit chain hashes a fixed ordered JSON array with a format marker, tenant, sequence, prior hash, UTC microsecond timestamp, opaque actor/case/policy IDs and enumerated operation and outcome. A per-organization head row serializes append. Verification recomputes every hash and link and checks the last sequence and hash against the head. The chain and head live under the same database authority.

## Original design and later-phase algorithms

Pseudocode specifies behavior for later implementation. Weights, caps, horizons, language lists, approval thresholds and prototype fixtures are policy inputs. Record source, scope, version, input digest and date with every decision. Use exact integer money in minor units, UTC timestamps with explicit local policy time zones, seeded randomness where needed, and a stable final ID tiebreak. Test on synthetic data and keep provider mode and measured versus estimated outcomes visible.

## Explainable risk scoring

**Inputs** are the current case version, as-of DPD, missed EMI count and eligible amount, confirmed repayment history, failed promises and approved behavioral signals from accepted case outcomes. Each signal has provenance, coverage, recency and a policy version. Never use personal characteristics, regional sentiment, device availability or hardship as adverse risk factors. Configure eligible signals and directions explicitly.

**Outputs** are integer risk from 0–100, ranked priority, band, top factor contributions, missing-data flags and a next-action recommendation with version. The configurable default classification is a distinct flag with its own reason and threshold.

```text
score(case, facts, policy, as_of):
    validate input provenance, freshness, ranges and units
    for each approved factor in policy:
        signal = normalize_and_clip(facts[factor], policy.factor_bounds)
        if unavailable: signal = policy.neutral_value; record missing reason
        contribution = policy.weight[factor] * signal
        record signed effect relative to the factor's neutral baseline
    assert nonnegative weights and fixed configured normalization denominator
    score = clamp(round(100 * sum(contribution) / sum(weights)), 0, 100)
    classify band using versioned inclusive lower bounds
    default = compare configured missed EMI count and/or amount using explicit comparator
    lane = FIELD if high else DIGITAL if low else MANAGER_REVIEW
    if mandatory fact missing or use is blocked: require review, keep score/lane rationale
    derive policy-permitted next-action candidates from lane and accepted case outcomes
    persist once per case/version/policy/input digest
    order open queue by score DESC, DPD DESC NULLS LAST, case ID ASC
```

An invalid or empty model config fails the job and marks the last score stale. Zero/missing DPD, stale source dates, currencies and zero weights require explicit tests. Closed cases retain historical scores and stay out of active queues. Test monotonicity for intended factors, exact boundaries, neutrality on missing factors, new confirmed-payment recalculation, repeatable weights, equal scores and exclusion of restricted signals.

## Intelligent agent allocation

**Inputs** are case lane, location/PIN, DPD band, score, required skills/language, scoped branch/portfolio, case estimated effort, agent coverage, availability, consented coarse verified position, workload capacity and recent performance adjusted for difficulty and sample size.

**Outputs** are ordered eligible candidates with reasons, assignment or review request, and proposed next visits. Keep estimates of route distance and schedule distinct from observed travel.

```text
allocate(case, agents, policy):
    require FIELD recommendation and unblocked assignment under Firewall
    candidates = active scoped agents covering PIN or approved neighboring zone
    filter by DPD/risk skill, language needs, active shift and available capacity
    compute distance from eligible location evidence; use coarse PIN estimate if absent
    for candidate:
        performance = blend eligible past outcomes toward team baseline at low sample size
        free_capacity = 1 - active_effort / max_capacity
        rank = weighted proximity + risk_skill_match + performance + free_capacity
    order by rank DESC, remaining effort capacity DESC, stable agent ID ASC
    if empty: create one scoped work item with unmet constraints
    lock case and affected agent capacities in stable order
    replay eligibility on current versions; choose or retry from fresh candidates
    close displaced assignment and open exactly one new assignment in same transaction
    record reasons, provenance and capacity change; invalidate old agent access
```

Suggest an ordered visit itinerary under configured travel, time windows and priorities from approved approximate distances. Label it as an estimate and keep worklist available when no map/provider data exists. An authorized manager can override preference/ranking with a reason and a qualified candidate. Tenant scope, hard capacity and Firewall gates remain binding. Test concurrent assignments, moving branch, PIN boundary, stale GPS, no agent, skewed performance samples, high-risk skill check, reassignment and cap exhaustion.

## Recovery Digital Twin

**Inputs** are a frozen scoped cohort, recoverable balances, score/risk bands, channels, permitted policy/shift geometry, unit cost/rate assumptions, capacity, horizon, seed and strategy settings. Compare digital-first, field-first and rules-based hybrid over the same snapshot.

**Outputs** are estimated recovered amount, operating cost, agent hours/workload, visit count, unresolved cases, blocked actions and sensitivity ranges. Display assumptions and simulator version. Keep simulation records outside operational events and charts showing achieved collections.

```text
simulate(snapshot, strategies, assumptions, seed):
    validate version, date horizon, bounded cohort and unit/currency consistency
    generate common repeatable uniform values keyed by seed/case/time/scenario draw
    for strategy in strategies:
        copy state and capacity; compute ordered work under same policy
        for tick in horizon:
            allocate only permitted actions within available capacity
            draw synthetic responses by documented conditional probabilities
            keep one simulated balance per case and cap recovery at remaining due
            log simulated costs, staff minutes and work left by cohort/tick
        aggregate amounts, costs, capacity utilization and uncertainty bands
    compare sensitivities by rerunning with bounded input ranges
    persist inputs and outputs only; send zero external calls
```

Document simplifying assumptions, correlated behaviors and unexplained cases. Compare ranges or quantiles over seeded replicates and show sample count. With empty portfolio, unknown unit cost or zero capacity, show eligibility/coverage and suppress misleading efficiency ratios. Test deterministic replay, favorable and adverse sensitivity, conservation of balance, disabled provider behavior and isolation from operational records.

## Compliance Firewall

**Inputs** are canonical actor/org/case/borrower, action type, channel, purpose, template revision, applicable policy and notices, trusted current time, borrower policy time zone, preferences/consent evidence, active holds, prior attempts and unexpired reservations.

**Outputs** are `ALLOW`, `DENY` or `REVIEW`, safe reason, policy revision, possible retry window and a sanitized audit entry. The dispatch worker treats review as blocked until resolved and always rechecks.

```text
evaluate(action, now):
    resolve actor, organization, role, assignment and target from server facts
    lock borrower contact scope and action identity in a stable transaction
    load effective policy; fail closed for missing scope, policy, time zone or required evidence
    evaluate hold, channel, purpose, consent, notices, approved template and fair-practice rules
    evaluate local contact window and rolling cross-channel / per-channel caps
    persist outcome, reason and version, including refusals, without sensitive message content
    reserve contact budget atomically when allowed; enforce one execution key per action
    queue delivery atomically; evaluate again before external execution
    if provider outcome is uncertain, reconcile using its reference and preserve cap until resolved
```

Suppression and time limits are configured policies, with no assumed legal cutoff. Use timezone-aware time conversion across date boundaries and daylight changes. Disputes, paid status, revoked access, missing policy and expired reservations follow safe-denial paths. Security denial at the edge records only permitted minimal audit metadata. A permitted decision may expire. Test window boundaries, concurrent sends, cross-channel caps, unknown time zone, policy changes between queue and delivery, templates, denied audit, and retry without a second message.

## Borrower Hardship Intelligence

**Inputs** are a scoped synthetic note in the borrower's original words, language, available reviewed transcript, consent/notice state, permitted repayment option catalog and existing decisions or disputes.

**Outputs** are reviewable statements/circumstance tags with provenance and confidence, relevant option candidates, explanation, reviewer and decision record. Hardship or mood does not increase collection pressure.

```text
assess_hardship(note):
    preserve original text, source language, observed time and capture mode
    if audio exists: run permitted local transcription and require confirmation if unclear
    extract candidate facts using permitted labels and evidence spans
    reject unsupported or schema-invalid assertions; mark unknown and conflicting evidence
    find lender-approved options matching verified eligibility and borrower preference
    send rationale, uncertainty and eligible options to scoped manager review
    record approval, rejection or edit with reason; publish only the reviewed proposal
    route any permitted borrower contact via Firewall and retain decision provenance
```

Separate translations, audio and annotations. AI may propose categories, never alter the original words or invent missed-payment reasons. Respect unclassified, duress cues, mixed languages, invalid audio and sensitive personal circumstances. A disputed fact routes to a human. Test preservation of source text, missing consent, hallucinated dates, no eligible offer, review rejection, optional model outage and cross-tenant denial.

## Tamper-evident hash-chained audit trail

**Inputs** are authorized event metadata, opaque subject IDs, operation ID, actor, action, outcome, reason, server time, policy version, safe evidence digest and previous tenant head. **Outputs** are append-only sequence, SHA-256 hash, head and independent checkpoint verification result.

```text
append(event, transaction):
    validate fixed canonical schema version and length limits
    head = SELECT tenant head FOR UPDATE
    sequence = head.sequence + 1
    meta = canonical_UTF8_json(domain, org, sequence, head.hash, sanitized_event)
    digest = SHA256(meta)
    insert audit_event with sequence, prev_hash and digest
    update head; commit with its business outcome and outbox where applicable
    checkpoint worker exports signed org/sequence/head to separately controlled storage

verify(org, events, checkpoint):
    walk contiguous sequence from defined genesis or trusted checkpoint
    recalculate each digest using recorded format and compare predecessor
    compare verified terminal sequence and hash against independent trusted manifest
    report first divergence, expected/observed ranges and checkpoint coverage
```

Define canonical JSON key ordering, timestamp precision, integer encoding, Unicode handling and genesis before migration. Include domain separator and schema version. Role grants restrict app update/delete, but a privileged party with the whole database could rewrite an unanchored chain. Show anchored versus local-only verification explicitly. Use references to protected evidence and digests that avoid guessing low-entropy sensitive values. Test concurrent appends, reordered/severed links, modified payload and tail truncation relative to an independent anchor; test failure rollback and verifier compatibility.

## Manager-approved learning loop

**Inputs** are traceable confirmed outcomes, score version, recommended and actual actions, eligible observations, approved metrics and scope. Exclude simulations, unverifiable outcomes, transient events and prohibited signals from production evidence. Synthetic data may exercise the process.

**Outputs** are candidate version, frozen dataset descriptor, offline comparison, reviewer disposition, activation and rollback lineage.

```text
propose_learning(base_version, sample, evaluation_policy):
    freeze chronological training/holdout and selection rules
    evaluate baseline and candidate on identical eligible holdout
    measure calibration, explainability, coverage, workload, recovery and policy-safety checks
    attach known confounders, subgroup caveats and impact examples
    save candidate as pending with proposed thresholds, weights or strategy changes
    scoped independent L1 reviewer must approve with justification
    lock current version and verify predecessor, review and rollback candidate
    activate at versioned effective time, enqueue bounded rescoring and preserve old decisions
```

Require minimum evidence thresholds, explicit sensitivity and review if sample/baseline comparability is weak. Use controlled policy-approved evaluation for causal claims. Roll back by activating a new immutable version copied from the last approved policy. Test label leakage, synthetic partition disclosure, declines, self-approval denial, competing approvals, audit provenance and reversible rollout.

## Regional borrower sentiment analysis

**Inputs** are approved or sufficiently supported source-language notes, reviewed label/confidence, note time, verified individual/city/state association, authorized scope and time window. **Outputs** are latest per-person trend with evidence, city and state mood indicators, counts, coverage and uncertainty.

```text
aggregate_sentiment(notes, authorized_scope, window):
    classify eligible note as positive, neutral, negative, mixed or unknown about repayment mood
    retain source language, evidence span and confidence; route ambiguity for review
    select latest eligible observation per borrower in the window by time and stable ID
    group by verified city and state independently using person rows
    compute per-label counts, distinct people and sampled-to-eligible coverage
    suppress small cells; display dominant positive/negative only when configured evidence supports it
    otherwise display neutral, mixed, insufficient or unknown with denominator and freshness
```

Derive state from underlying people rather than averaging city percentages. Keep unknown geographies in a separate coverage bucket. Consider sarcasm, translations, repeat notes, repeated borrowers across several cases, consent and person location moves. Sentiment is for context/aggregate reviews only. Avoid using inferred mood to penalize people or regions. Test repeat-note bias, city/state recomputation, suppression, multilingual labels, role visibility and missing coverage.

## Promise-to-pay escalation

**Inputs** are case, active promise and amount, resolved due time and policy grace, confirmed eligible posting events, reversals, payment effective times, current balance, dispute/hardship holds and owner scope. **Outputs** are trackable promise status, delay/reversal reason, idempotent next-action or escalation work and case timeline.

```text
evaluate_promise(promise, now):
    lock case and promise; process latest eligible balance and verified postings
    eligible = allocate confirmed net credits once to this promise using its ledger window
    if eligible reaches promised amount by effective cutoff: record fulfilled
    else if now is before cutoff: record active or partial progress
    else:
        mark broken once; choose scoped owner and reason from current policy and holds
        insert next-action or manager review work item using promise/version/cause key
        run any proposed external contact through Firewall before execution
    if late confirmation/reversal changes the outcome:
        append correction and close or re-evaluate any unexecuted work without rewriting history
```

Use accepted promise time as window start, the inclusive due time after configured grace as cutoff, and same-currency credits only. A superseded promise's effective window ends immediately before the successor is accepted. Allocate credits to one qualifying window by effective time and stable event ID, and apply reversals to the same allocation as the original credit. A late webhook for an on-time confirmed payment can correct a prior result; a genuinely late payment records late resolution with the breach history preserved. An open dispute routes to an owner and can block contact without hiding a promise. Test exact cutoff, partial net credits, supersession, scanner replay, late/out-of-order gateway events, reversals, a paused case and missing manager fallback.
