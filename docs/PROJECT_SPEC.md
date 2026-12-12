# Recover-IQ product specification

Status: proposed. Repository baseline and verified checks are in [PROGRESS](PROGRESS.md). Requirement IDs and physical PDF page locators are in [REQUIREMENTS_MATRIX](REQUIREMENTS_MATRIX.md).

## Product and source boundaries

Recover-IQ is a mobile-first recovery prototype for banks and NBFCs under Quasar 5.0 FinTech PS01. Spreadsheets, fragmented recovery channels and delayed field updates give teams inconsistent case status and weak evidence of policy adherence. The product turns overdue-account and field data into a ranked portfolio queue, coordinated field and digital actions, gateway-backed settlement and auditable visibility. The portfolio owns the case across users, call-centre or field work and automated communication. Source: official PS pp. 1–3, submission p. 2.

The official FinTech section spans physical PDF pp. 1–5 and includes 17 labeled essentials on pp. 4–5. Its expected outcome is a working mobile-first prototype, trustworthy shared visibility from intake through resolution, evidence of trust, accountability and compliance at each step, and a credible pilot-to-scale path. The section supplies no separate scored rubric, weights or demo format. Use those stated outcomes and the 17 essentials as the acceptance basis. Other domains' criteria are outside PS01. The team's submission is six physical PDF pages, including the cover. Its printed numbers are one lower because the cover is unnumbered.

## Users and responsibilities

| Interface | Primary users and scope | What they can do |
| --- | --- | --- |
| Executive | Authorized lender leadership within designated portfolios | Review live recovery rate, ageing, cost, agent and field activity aggregates, regional mood, exceptions and exports. Compare model-approved reports across branches with masked evidence drill-down. |
| L1 Manager | Portfolio or region supervisor with explicit scope | Manage policy and score versions, resolve escalations, approve learning changes, review hardship exceptions and audit health, compare strategies, and supervise L2 and branch capacity. |
| L2 Manager | Branch or delegated team supervisor | Triage queues, assign and reassign agents, balance capacity, verify GPS check-ins, act on broken promises and disputes, review notes and standard hardship recommendations, inspect team performance. |
| Agent | Assigned field worker or authorized service agent | Work a ranked mobile list, review case history, record calls and visits, capture GPS and evidence, type or dictate a borrower statement, log promises or disputes, initiate permitted payment, see progress and a computed leaderboard, and resolve offline sync issues. |
| Borrower | Verified person with an explicit case relationship | View a limited case summary, pay through a secure test link or capture flow, retrieve verified receipts, make and track promises, lodge disputes or request hardship review, and choose available language/accessibility options. |

Role scope is checked at every read and action. The borrower portal is a proposed interface that operationalizes the submission's digital self-cure commitment. The official PS explicitly names the four staff roles. Detailed navigation and permissions live in [UI_SPEC](UI_SPEC.md) and [SECURITY](SECURITY.md).

## Functional flows and acceptance

| Workflow | User journey and required behavior | Trace |
| --- | --- | --- |
| Intake and identity | Import synthetic overdue records through lender CSV or API with normalized institution, external account ID, source status, DPD, missed EMIs, money and dates. Give each account exactly one shared case. Show row-level errors, duplicate and stale rows, and retained source lineage. A single borrower may have several accounts. | PS-01, PS-15, PS-22, PPT-15 |
| Score and route | Compute a dynamic score with reasons and next-action rationale on intake and relevant verified changes. Provide deterministic priority ranking. Route high-risk to skilled field capacity and low-risk to digital self-cure. Route uncertain facts and holds to review while retaining the lane recommendation. Use configurable missed-EMI default classification as a separate, auditable flag. | PS-02–04, PS-15, PPT-01–02 |
| Plan and assign | L2 reviews PIN, DPD bucket, location, risk, skills, workload and past performance with eligibility reasons and missing-data behavior. L1 and L2 can compare strategies in the Twin with projections and capacity caveats. Assignment, reassignment, and route suggestions preserve workload caps and shared visibility. | PS-04, PPT-02, PPT-07, PPT-29 |
| Field visit | Agent opens assigned worklist, history and permitted actions. A policy-authorized contact or visit can capture device and server timestamps, GPS accuracy and result. Record call, visit, outcome, promise, dispute and note with offline outbox feedback. Keep pending offline data visible as pending and reconcile revoked assignments safely. | PS-05–06, PS-12, PS-17, PPT-04, PPT-20 |
| Digital self-cure | Policy checks precede SMS, WhatsApp and email nudges. Frequency caps and quiet hours apply to configured contact policy even across channels and devices. Borrower receives a secure link, can pay, promise, dispute or ask for support. Track delivery or simulation status separately from resolution. | PS-03, PS-07, PS-08, PS-10, PS-18, PPT-03, PPT-08 |
| Payment and receipt | Authorized agent initiates on-the-spot hosted checkout, or borrower opens a secure link. Verify exact signed gateway evidence and settle each payment once. Support partial and EMI amounts. Show a confirmed digital receipt promptly after posting. Leave case open for residual balance and close only with confirmed full settlement. | PS-08–09, PS-22, PPT-05, PPT-16 |
| Promise and dispute | Save promised amounts and due dates, check confirmed qualifying postings, and flag broken promises to the next permitted step or designated manager. Route disputes to a named scoped owner and suspend the applicable contact actions under configured policy pending decision. Keep routing separate from ability to post a verified payment. | PS-10, PS-18, PPT-03, PPT-08 |
| Hardship and borrower voice | Preserve the borrower's exact typed words or reviewed original-language transcript, language and timestamp. Capture reason, promised date and circumstances without rewriting the evidence. Prompt for local-language review when needed. Propose available repayment options with rationale and route to a human. | PS-17, PPT-04, PPT-09, PPT-13 |
| Management and improvement | Live views show computed collection rate, DPD ageing, cost per recovery, verified agent performance and field activity, promises, compliance exceptions and city/state sentiment. A scoped individual view shows sentiment evidence. Agents see calculated progress and leaderboard eligibility. Managers review outcome-derived versions and approve or reject before activation. | PS-11, PS-16, PS-19–20, PPT-06, PPT-18 |
| Protection and audit | Apply role-restricted masking, encryption, retention, access and fair-practice controls. Record allowed, denied and critical state-altering actions, pin policy revisions, and make audit tampering detectable. Verify consistency from separate authenticated staff sessions. | PS-13–14, PS-21–24, PPT-08, PPT-17, PPT-22 |

## Functional and non-functional boundaries

- Intake supports CSV dry-run and committed import plus authenticated partner API ingestion. Active, NPA and written-off are source account classifications on the slide, with terms and balances supplied by the lender. Eligibility or accounting implications need lender configuration and review.
- Use deterministic explainable rules for the baseline, approved optional AI for language support, SHA-256 audit chaining, and human decisions for uncertain or material actions. Support branch pilots, regional branch supervision and organization-separated enterprise portfolios. Adapting the workflow to microfinance and recovery agencies is a future scope claim from submission p. 5.
- Operate with standard laptops and GPS-enabled smartphones. Design for small screens, keyboard and assistive use, weak connectivity, bounded sync, readable error recovery and transparent pending state. See [UI_SPEC](UI_SPEC.md).
- Use authorization at the database and service layers. Record trusted server times; retain device occurrence times and confidence separately. Prevent duplicate outcomes under retries, parallel writes and provider delivery reordering. Scope aggregate metrics to permissions and window; display last update and data coverage.
- Prefer small payloads, keyset pagination, bounded jobs and indexed aggregates. Benchmark a representative synthetic branch, region and portfolio set before reporting capacity or latency. Establish verified limits and operational alerts before exposing larger cohorts. No source latency, throughput, uptime or recovery percentile is given.
- Standardize reason codes, evidence links, reporting as-of times, policy revisions and data classification. The prototype runs at ₹0 incremental spend and uses synthetic records and labeled sandboxes or simulations. Treat external APIs and connection failure as expected, with safe fallbacks in [ARCHITECTURE](ARCHITECTURE.md).

## Measurement and business evidence

Use fixed cohort, window and currency per metric. For amount-based collection rate divide confirmed net collections applied to the cohort during the window by its eligible opening due amount and disclose both. Report settled-case count separately. Ageing uses the reported/computed DPD bucket at the as-of date. Show cost per recovered case as attributable logged recovery cost divided by confirmed settled cases. Report cost-to-collect per rupee separately. Preserve unattributed costs and missing denominator warnings. Agent performance uses recorded eligible assignments, completed authorized visits and reconciled attributable recoveries, with workload and attribution rules disclosed. Late reversals restate the original cohort consistently.

| Submission p. 5 proposed pilot target | Proposed measurement against a frozen baseline |
| --- | --- |
| 30% fewer unnecessary field visits | Compare avoidable visits using agreed labels for duplicate work, prior cure and trials that a permitted digital action could resolve. Label counterfactual cases and verify them separately. |
| 20% lower operational recovery cost | Compare attributable activity, travel, communications and operational cost for comparable cohorts. Use actual costs for pilot claims and scenario unit costs for simulations. |
| 25% higher agent productivity | Compare eligible completed cases or tasks per staffed agent-hour with skill, geography, difficulty and time window disclosed. |
| 50% lower manual reporting work | Time equivalent report preparation tasks using a reproducible baseline and retain measurement logs. |
| Zero duplicate cases | Detect repeated canonical account keys after concurrent and repeated ingestion. |
| Zero unverified payment closures | Reconcile every closure to confirmation and exact settlement evidence, including negative and retry tests. |
| 100% recovery action traceability | Match all attempted/replayed and accepted business actions against their required audit decisions and evidence using explicit denominators. |

These seven figures are proposed pilot targets and await validation. The 36-hour build window and ₹0 prototype budget are submission commitments. Submission p. 4 gives an indicative production estimate of ₹6,900–14,000 monthly for 1,000 borrowers and 20 agents, with cloud/data ₹4,300–6,500, AI/comms ₹1,100–3,000, maps/GPS ₹0–1,000, security/storage ₹1,500–3,500 and gateway fees per transaction. Its exclusions are taxes, labor, transaction fees and compliance audits. Preserve this as a dated deck estimate without assuming capacity or endorsing component totals or current pricing.

The deck anticipates improved accountability for lenders, reduced manual work and travel for agents, visibility for managers and accessible, fair repayment support for borrowers. It frames economic efficiency, reduced harassment, transparency, paperless operations and avoided fuel/emissions as expected benefits, and associates them with SDGs 8, 9, 16 and 13. Treat carbon and outcome estimates as hypotheses with documented measurement methods.

Submission p. 6 proposes subscription SaaS, enterprise licensing, usage pricing and premium analytics. It maps public/private banks, NBFCs, microfinance and agencies to direct B2B, partners, pilots and fintech events, with support, SLA service and model improvement as proposed customer relationships. Partners include lenders, payment, communication and cloud/AI providers. The operating model uses AI-assisted recovery, compliance, agent/case operations, analytics and simulation, supported by cloud, data/APIs and field teams. The deck's illustrative TAM, SAM and SOM are ₹30 crore, ₹6 crore and ₹30 lakh. Commercial terms, market sizing, vendor comparisons and customer claims require independent substantiation before external use. The prototype demonstrates Recover-IQ capabilities only.

## Source gaps and design resolutions

| Source gap or tension | Proposed resolution and verification |
| --- | --- |
| PS p. 2 lists proximity, performance and risk; p. 4 lists PIN and DPD. | Apply both, plus workload and skills from PS and deck, in the ordered allocation rules. Validate by toggling each input and verifying eligibility and ranking. |
| PS p. 4 says “more amount of missed EMIs” without defining count, amount, or threshold. | Version a lender-selected rule with count, amount or both, a precise inclusive comparator and tests. Keep the status source and the computed flag distinct. |
| Deck p. 3 mentions borrower/account deduplication. PS requires one case per account. | Canonicalize account identity within the lender organization. Apply authoritative borrower-key matching separately and queue ambiguous merges. Legitimate multi-account borrowers retain all cases. |
| PS p. 2 prohibits premature paid/closed states; deck p. 3 promises partial or EMI payments. | Confirm each payment independently and show receipts and remaining due. Mark paid and then closed only for confirmed full settlement with no unresolved financial discrepancy. Preserve reversal history. |
| Offline voice/GPS and real-time dashboards both appear in the deck. Device permissions, language list and model runtime are unspecified. | Capture notes and available GPS offline, queue transcription locally or on reconnect, offer text capture and label unverified timestamps. Show realtime only for synchronized events. Benchmark nominated local languages and target hardware before claiming coverage. |
| Exact policies, jurisdiction terms, retention periods, dispute SLAs, receipt contents and consent requirements are unspecified. | Have a lender-approved configuration and privacy/compliance review. The diagram names RBI, CERT-In and DPDP and the deck lists regulatory references. Treat those as review inputs; avoid inferring legal rules, certifications or current applicability from the slides. |
| Opaque performance and market claims and third-party feature marks are in the deck. | Treat targets, estimates, SDG impact and market numbers as hypotheses and external capability cells as deck assertions. Verify only Recover-IQ behavior in acceptance and use approved source checks for external claims. |
| PS provides no scored rubric, event deadlines beyond the deck's 36-hour build claim, production sizing SLA, or online/final demo format. | Use PS pp. 1–5 as acceptance, proposed demo sequences in the plan, and organizer confirmation for formal presentation logistics. |

See [ARCHITECTURE](ARCHITECTURE.md) for integration modes, [ALGORITHMS](ALGORITHMS.md) for decision behavior, [DATABASE](DATABASE.md) for invariants, and [IMPLEMENTATION_PLAN](IMPLEMENTATION_PLAN.md) for demonstration gates.
