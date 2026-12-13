# Recover-IQ database

## Phase 10A verification

The dedicated hosted project applied the same 20 migrations as the Phase 9 local reference. Its 42 public tables are all RLS-enabled, with 28 public policies, 40 public security-definer routines and zero anonymous execute grants to public application routines. The application fingerprints matched the reference after normalizing Windows line endings. Realtime publishes inserts and updates for `public.case_updates` alone.

The initial hosted seed created two synthetic organizations, four branches, four portfolios, six borrowers, eight loan accounts and cases, four active policies, four recovery agent profiles and 18 demo accounts. Later verification adds synthetic evidence to this baseline through the approved role and fixture workflows. [Cloud database gate](DEPLOYMENT.md#phase-10a-cloud-database-gate)

## Phase 8 schema

Migrations 012–015 add `strategy_runs`, `hardship_requests`, `borrower_geo`, `note_reviews` and `policy_evaluations`, for 40 public RLS tables. The strategy snapshot is immutable and excluded from the browser projection. Regional review and geography stay behind checked functions. Policy evaluations link to one versioned proposal. The checkpoint signer keeps its private key and signed artifacts outside the database. Existing case and payment tables remain the operational authority.

## Phase 7 schema

Migrations 010 and 011 add `payment_intents`, `payment_events`, `payment_postings`, `receipts`, `cost_entries` and `case_updates` for 35 public RLS tables. `riq_private.sandbox_signing` holds one random local-only key. The local signer and private database verifier use HMAC-SHA256 over the raw event bytes. The case projection exposes the exact ledger-derived balance and paid date. A refund posts a linked negative entry, preserves the original receipt and reopens a case with a remaining balance.

## Phase 6 schema

Migrations 008 and 009 add five public RLS tables, bringing the local total to 29. `field_leases` pins assignment, case version and expiry. `activities` stores original words and optional coarse device evidence. `delivery_receipts` binds an actor's operation and content hash to an accepted result. `promises` and `disputes` use tenant-scoped case relationships and authenticated writes. `work_items` gained typed promise and dispute references with uniqueness for repeated escalation. Intake continues to use one canonical case for each loan.

## Phase 5 schema

Four migrations extend the 13 Phase 4 tables to 24 public tables. Existing case and loan UUIDs are preserved.

| Migration | Changes |
| --- | --- |
| `20261212000400_recovery_foundation.sql` | Adds `policy_versions`, `audit_heads`, `audit_events`, `assignments`, `case_inputs`, `risk_scores` and `work_items`. Copies Phase 4 assignments into open rows, switches case RLS and drops the legacy assignment column. |
| `20261212000500_risk_and_policy.sql` | Adds effective policies, independent approval, versioned assessments, source/evidence triggers and a security-invoker `ranked_cases` view. |
| `20261212000600_allocation.sql` | Adds ranked candidates and version-checked assignment/reassignment. Agent profiles hold eligibility and capacity. |
| `20261212000700_firewall.sql` | Adds `contact_preferences`, `recovery_actions`, `operation_receipts` and `outbox_jobs`. Provides requester, transactional reservation and local simulation commands. |

Tenant-scoped foreign keys prevent cross-organization links. Partial unique indexes enforce one active policy per branch/portfolio pair, one open assignment per case and one open work item per case/reason. The contact receipt key is organization plus operation UUID. Staff and assigned agents read permitted projections. Management routes use typed PostgREST RPCs. Trusted fixture provisioning and simulated dispatch use the named local database container.

Policy activation retains previous records and recalculates its scoped cases synchronously. The local worker selects a bounded batch of pending jobs. A production scheduler, independent audit anchoring, keyset pagination and provider reconciliation remain future work.

## Phase 4 implemented schema

PostgreSQL 17 on the local Supabase stack holds the following 13 tables. Their definitions live in `supabase/migrations/20261212000100_tenancy.sql`. Every table has a UUID primary key, creation and update timestamps and a row version. Update triggers advance timestamps and versions. Composite organization foreign keys enforce consistency between tenant-owned rows.

| Tables | Implemented relationship and constraint |
| --- | --- |
| `organizations`, `branches`, `portfolios` | An organization owns both dimensions. Each branch or portfolio code is unique within its organization. |
| `memberships`, `membership_scopes`, `agent_profiles` | One membership per organization and auth subject, five allowed roles and an active flag. A staff scope is an exact branch/portfolio pair. Each agent profile references one membership. |
| `borrowers`, `borrower_private` | The organization and source person key identify a borrower. An explicit portal membership enables borrower reads. The protected table holds encrypted fixture data with restricted grants. |
| `loan_accounts`, `cases` | The organization and normalized account reference identify a loan. Multiple accounts can reference the same borrower. A unique account FK allows one recovery case, with an optional assigned member. The intake transaction creates both records together. |
| `intake_batches`, `intake_rows` | The organization and UUID import key identify a batch with its actor, scope, file digest, request digest and summary. One outcome per batch/row records a disposition and optional case ID. |
| `case_history` | Accepted creation and DPD updates append an event with case ID, source version and database timestamp. Clients can read permitted history. |

Indexes support active memberships by subject, account scope, assigned cases, chronological case history and scope-specific batch history. `20261212000300_case_directory.sql` creates a security-invoker case view with status, DPD, opening amount in minor units, currency and source version. Client types in `src/types/database.ts` were generated from the migrated database.

### Intake API contract

`20261212000200_intake.sql` defines the sole application intake writer. Submit a JSON object to `POST /rest/v1/rpc/import_cases` using the local publishable key and a signed-in L1 access token. The SDK equivalent is `client.rpc("import_cases", payload)`. Both the CSV screen and the API integration tests use that endpoint.

| Parameter | Accepted value |
| --- | --- |
| `p_org`, `p_branch`, `p_portfolio` | UUIDs of a branch/portfolio pair granted to the active membership. |
| `p_key` | A caller-generated UUID retained for retry of the same request. |
| `p_file_digest` | Lowercase hexadecimal SHA-256 of the source bytes. The CSV screen hashes the original file. |
| `p_rows` | Array of 1–500 objects, with a 1,000,000-byte limit on the database JSON representation. The browser also bounds the uploaded file size and previews the first 20 rows. |

Each row takes `account_ref`, `borrower_ref`, `dpd`, `opening_due_minor`, `currency` and `source_version`. References are trimmed and uppercased, preserving leading zeros. Accepted identifiers contain 1–64 ASCII letters, digits, hyphens or underscores. DPD, source version and opening amount are positive integers. Currency is INR. Supply amounts and versions as decimal digit strings to preserve their exact values in transit.

The transaction locks the active membership and its scope, serializes intake per organization, and computes its own SHA-256 over the scope, claimed file digest and parsed rows. The same actor and exact request can replay the batch. Changed content or actor under that key is rejected. A new key can record duplicates without creating cases. Invalid fields, stale versions, same-version divergence, insufficiently consistent identity/balance and scope conflicts have row-level dispositions. A higher version may update DPD and source version only. Case status is constrained to open. Successful calls return the batch UUID for reading the summary and ordered rows.

### Design boundaries

The local model uses a single lender namespace per organization. Adding a second feed needs an explicit namespace and alias migration before ingestion. Partner credentials, transfers, administrative closure and live provider integration remain future work. The Phase 3 design below describes the original 37-table target. Supabase-managed auth users, object storage, views and indexes sit outside that count.

## Types and integrity conventions

- Tenant tables use `org_id uuid NOT NULL REFERENCES organizations(id)`. Each ordinary tenant table has `id uuid PRIMARY KEY` and `UNIQUE (org_id, id)` for composite references. Tables with an explicit natural/composite PK below use that key. All intra-tenant FKs include `org_id`. Case-bound child-to-child references additionally include `case_id` where a cross-case link would violate integrity, with corresponding composite unique keys. Membership links resolve an authenticated subject through its active organization membership.
- Unqualified IDs below are UUIDs, money is nonnegative bigint minor units unless marked signed, currency is an approved ISO code, timestamps are `timestamptz` UTC, local promise dates are resolved once using an explicit IANA zone, coordinates include accuracy and consent, and percentages/scores use bounded decimal or integers. Essential fields are required, nullable fields are explicitly conditional. JSONB payloads are small and schema-versioned. Separate private data from display projections.
- Mutable aggregates have server-owned `created_at`, `updated_at` and a monotonically increasing `version` for compare-and-set writes. Timelines retain both accepted and observed timestamps; client clock skew is recorded evidence. Append-only entities include provider evidence, ledger postings, assessment history and audit events.
- Use restrictive FK deletes for linked facts. Use controlled revocation, retention jobs, redaction and legal holds under approved policy. For the prototype keep a complete synthetic demonstration history within its configured retention window.

## Proposed inventory

### Identity, intake and one case per account

| Table | Principal columns and references | Keys and constraints |
| --- | --- | --- |
| `organizations` | `id`, `slug`, `name`, `default_timezone`, `status` | PK id, unique slug. |
| `branches` | `id`, `org_id`, `code`, `name`, `region_key`, `timezone`, `active` | Unique organization/code. |
| `portfolios` | `id`, `org_id`, `code`, `name`, `currency`, `active` | Unique organization/code; branch scope is independent from portfolio. |
| `memberships` | `id`, `org_id`, `user_id → auth.users`, `role`, `status`, `display_alias` | Unique organization/user, five named roles, active/suspended/revoked states. |
| `membership_scopes` | `id`, `membership_id`, optional `branch_id` and `portfolio_id`, `scope_kind` | Membership/branch/portfolio FKs. Explicit all-organization scope is separately restricted. Unique scope per member with NULL-safe uniqueness. |
| `agent_profiles` | `id`, `membership_id`, `home_branch_id`, `pin_coverage`, `languages`, `skills`, `capacity_points`, availability window, optional consented coarse location and observed time | Unique membership; positive capacity and validated codes; FK to active agent enforced when assigning. |
| `borrowers` | `id`, `identity_namespace`, `source_person_key`, optional `portal_membership_id`, `display_alias`, `language`, `city_code`, `state_code` | Unique organization/namespace/person-key for authoritative IDs. Explicit reviewed portal link; restrict to authorized borrower role. |
| `borrower_private` | `borrower_id`, encrypted contact/name/address data, `key_version`, optional tokenized contact lookup digest, retention and legal hold fields | PK organization/borrower, private schema, purpose logged on access. |
| `contact_preferences` | `id`, `borrower_id`, `channel`, `purpose`, `state`, `notice_version`, `recorded_at`, `effective_at`, optional expiry, `evidence_ref` | Ordered preference/notice revisions. Unique subject/channel/purpose/revision; latest effective policy is read under dispatch lock. |
| `loan_accounts` | `id`, `borrower_id`, `source_namespace`, `external_account_id_norm`, `portfolio_id`, `branch_id`, `source_status`, `source_version`, `as_of_at`, `dpd`, `missed_emi_count`, `missed_emi_minor`, `currency`, `opening_due_minor` | Unique organization/namespace/normalized external account ID, independent of importer, branch or portfolio movement. Monotonic source version per account. |
| `cases` | `id`, `account_id`, `status`, `lane`, `due_minor`, `confirmed_net_minor`, `default_flag`, `default_policy_id`, optional `settlement_posting_id`, `paid_at`, `closed_at` | Unique organization/account. Settlement evidence and balance conditions in transition transaction; account borrower and scope maps by join. Identity's namespace and normalization rules must be versioned; cross-source aliases need confirmed lender mappings. |
| `intake_batches` | `id`, actor or integration ID, `source_namespace`, `transport`, `import_key`, `file_digest`, `status`, `summary` | Unique organization/source/import-key; identical replay returns linked summary; digest mismatch on same key errors. |
| `intake_rows` | `id`, `batch_id`, `row_no`, normalized digest, `disposition`, optional `account_id`, safe `error_code` | Unique batch/row. Invalid and stale rows never mutate a case. Avoid persisting raw input containing sensitive data. |

### Field evidence and intelligence

| Table | Principal columns and references | Keys and constraints |
| --- | --- | --- |
| `case_activities` | `id`, `case_id`, `actor_membership_id`, `activity_type`, `outcome_code`, `observed_at`, `accepted_at`, optional protected GPS lat/lng/accuracy, `gps_state`, optional `action_id`, `operation_id` | Unique organization/operation ID per accepted activity. Lat/lng bounds and nonnegative accuracy. A verified check-in requires authorized attempt, location evidence and timestamp provenance; a no-fix entry is explicitly flagged. |
| `borrower_notes` | `id`, `case_id`, `author_id`, `capture_mode`, `language_code`, `original_words_ciphertext`, optional `translation_ciphertext`, `promised_date_hint`, `captured_at`, `review_status`, prior note revision ID | Store original typed or reviewed source-language words with source provenance. Corrections append a revision. Translation and inferred facts are separate. |
| `case_attachments` | `id`, `case_id`, optional `note_id`, `uploader_id`, `kind`, `object_key`, MIME, size, digest, consent evidence, status and retention expiry | Unique protected object key; case-bound FK, tenant prefix and private bucket; size/MIME controls and access policy. |
| `hardship_reviews` | `id`, `case_id`, `note_id`, `rule_version`, `suggested_tags`, `option_refs`, `provenance`, `state`, optional `reviewer_id`, `decision_at`, `reason_code` | Per-case note/revision uniqueness; allowed review transitions; only reviewed decisions can link approved assistance actions. |
| `sentiment_observations` | `id`, `case_id`, `note_id`, `label`, `confidence`, `language_code`, `city_code`, `state_code`, `model_version`, `observed_at`, `review_status`, optional override link | Unique note/model/version observation; confidence bounds; preserve neutral, mixed and unknown. Regional coverage derives from eligible distinct borrowers. |
| `risk_scores` | `id`, `case_id`, `model_policy_id`, `case_version`, `features_digest`, `score`, `band`, contribution reasons, `recommended_lane`, `next_action_code`, `scored_at` | Score 0–100; unique case/policy/input digest. Current projection chooses highest accepted case version and valid policy. |
| `assignments` | `id`, `case_id`, `agent_membership_id`, `assigned_by`, `started_at`, optional `ended_at`, `reason_code`, `effort_points`, `decision_snapshot` | Partial unique index on organization/case where ended_at IS NULL; enforce capacity under agent lock and close prior row on reassignment. |
| `simulation_runs` | `id`, `requester_id`, scope, cohort/version digest, as-of, `strategy_inputs`, seed, `assumptions`, `result`, model/policy IDs, state | Reproducible bounded scenario; read-only case projection; no dispatch or ledger effects. |
| `learning_proposals` | `id`, `base_policy_id`, `proposed_policy_id`, `dataset_digest`, cohort windows, metrics, explanation, state, creator/reviewer IDs, review time and reason | Unique organization/proposed policy; no self-approval; optimistic version check against current active predecessor. |
| `policy_versions` | `id`, scope by org and optional portfolio, `kind`, `revision`, `state`, `effective_at`, `payload`, proposer/approver IDs, provenance, optional superseded ID | Unique scope/kind/revision; exactly one current resolution per kind and scope/time; if organization and portfolio rules overlap, apply the documented precedence and stricter mandatory protections. |

### Recovery operations and delivery

| Table | Principal columns and references | Keys and constraints |
| --- | --- | --- |
| `recovery_actions` | `id`, `case_id`, `borrower_id`, actor, `action_type`, channel/purpose, `requested_at`, `decision_at`, `execution_status`, `reason_code`, policy ID, `reservation_expires_at`, provider reference, `operation_id` | Unique organization/operation ID; index caps by borrower/channel/time and state. Borrower must resolve via case. Pending reservations count against caps transactionally. |
| `promises` | `id`, `case_id`, `promised_by`, `created_at`, `due_local_date`, `due_at`, time zone, `promised_minor`, currency, `state`, optional `supersedes_id`, `matched_confirmed_minor`, decision time | Positive amount; one active promise per case by prototype policy; historical promises remain queryable. Store policy and cutoff semantics at creation. |
| `disputes` | `id`, `case_id`, `opened_by`, `category`, protected details ref, `owner_id`, `state`, optional SLA deadline, `resolution_code`, `resolved_at` | Owner must have appropriate scope; prevent duplicate open work items using explicit request ID. Multiple distinct disputes may coexist. |
| `work_items` | `id`, `case_id`, optional `promise_id` or `dispute_id`, `type`, owner/team, `cause_key`, due, state, policy and decision ref | Unique organization/cause key for deterministic escalation; prevent replay from creating another task. |
| `outbox_jobs` | `id`, topic, dedupe key, optional `case_id`, payload refs, mode, `status`, `run_after`, lease expiry, attempts, last safe error | Unique organization/topic/dedupe key. Indexed pending jobs, bounded lease/retry and dead-letter visibility. |
| `operation_receipts` | `id`, `principal_id`, `operation_id`, type, request digest, outcome/resource refs, `accepted_at` | Unique organization/principal/operation ID; same digest returns previous result, mismatch fails. Server checks current authority before disclosing replay data. |

### Settlement, costs and audit

| Table | Principal columns and references | Keys and constraints |
| --- | --- | --- |
| `payment_intents` | `id`, `case_id`, requester, `provider`, `mode`, `merchant_ref`, provider order/link ID, intended amount, currency, method, status, expiry, `operation_id` | Unique provider/mode/merchant/order when present and organization/operation. Amount, currency, case and merchant mapping bind the checkout. |
| `payment_events` | `id`, `intent_id`, provider/mode/merchant, `provider_event_id`, provider payment ID, event type, verified body digest, event/received times, status | Unique provider/mode/merchant/event ID. Same ID with different digest raises investigation. Quarantine authenticated unmatched events privately with nullable intent and no posting. |
| `payment_postings` | `id`, `case_id`, `intent_id`, `event_id`, provider/mode/merchant, `provider_payment_id`, `provider_financial_id`, kind, signed minor units, currency, `effective_at`, optional `reverses_posting_id` | Unique provider/mode/merchant/financial ID plus one capture per provider payment. Each reversal links a confirmed credit, with total reversals bounded by it. Amount/scope mismatches enter reconciliation before case mutation. |
| `receipts` | `id`, `case_id`, `posting_id`, `receipt_no`, `issued_at`, masked display snapshot, delivery status | Unique organization/receipt number and posting ID. Issue on confirmed credit; refund/reversal evidence produces an adjustment document if policy calls for it. |
| `cost_entries` | `id`, `case_id` when attributable, source ref, branch/portfolio attribution, category, amount, currency, observed date, estimate flag | Unique source/type per organization; reject negative or currency mismatches unless recorded as typed corrections. Separate actual and modeled totals. |
| `audit_heads` | `org_id`, current sequence/hash, format version | PK organization; one serialization lock per chain. |
| `audit_events` | `id`, optional `case_id`, `seq`, `prev_hash`, `event_hash`, `format_version`, actor/resource/action IDs, reason, outcome, policy, redacted evidence digest, trusted timestamp | Unique organization/sequence; append-only privileges, no sensitive plaintext in canonical payload, explicit ordering. |
| `audit_checkpoints` | `id`, `org_id`, sequence/head hash, `anchored_at`, signer key ID, external reference, verification state | Unique organization/sequence; compare with independent manifest or verifier copy. Local-only checkpoints disclose their weaker assurance. |

## Entity relationships

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ MEMBERSHIPS : authorizes
    ORGANIZATIONS ||--o{ BRANCHES : operates
    ORGANIZATIONS ||--o{ PORTFOLIOS : owns
    ORGANIZATIONS ||--o{ BORROWERS : scopes
    MEMBERSHIPS ||--o{ MEMBERSHIP_SCOPES : grants
    MEMBERSHIPS ||--o| AGENT_PROFILES : describes
    BORROWERS ||--o| BORROWER_PRIVATE : protects
    BORROWERS ||--o{ CONTACT_PREFERENCES : records
    BORROWERS ||--o{ LOAN_ACCOUNTS : holds
    PORTFOLIOS ||--o{ LOAN_ACCOUNTS : groups
    BRANCHES ||--o{ LOAN_ACCOUNTS : services
    LOAN_ACCOUNTS ||--|| CASES : identifies
    INTAKE_BATCHES ||--o{ INTAKE_ROWS : contains
    LOAN_ACCOUNTS |o--o{ INTAKE_ROWS : reconciles
    CASES ||--o{ ASSIGNMENTS : assigns
    MEMBERSHIPS ||--o{ ASSIGNMENTS : receives
    CASES ||--o{ CASE_ACTIVITIES : records
    CASES ||--o{ BORROWER_NOTES : preserves
    CASES ||--o{ CASE_ATTACHMENTS : stores
    BORROWER_NOTES ||--o{ HARDSHIP_REVIEWS : supports
    BORROWER_NOTES ||--o{ SENTIMENT_OBSERVATIONS : informs
    CASES ||--o{ RISK_SCORES : scores
    CASES ||--o{ RECOVERY_ACTIONS : authorizes
    CASES ||--o{ PROMISES : tracks
    CASES ||--o{ DISPUTES : tracks
    CASES ||--o{ WORK_ITEMS : queues
    CASES ||--o{ PAYMENT_INTENTS : requests
    PAYMENT_INTENTS |o--o{ PAYMENT_EVENTS : verifies
    PAYMENT_EVENTS ||--o{ PAYMENT_POSTINGS : posts
    PAYMENT_POSTINGS ||--o| RECEIPTS : issues
    CASES |o--o{ COST_ENTRIES : attributes
    POLICY_VERSIONS ||--o{ RECOVERY_ACTIONS : governs
    POLICY_VERSIONS ||--o{ LEARNING_PROPOSALS : guides
    ORGANIZATIONS ||--o{ SIMULATION_RUNS : analyzes
    ORGANIZATIONS ||--o{ OUTBOX_JOBS : delivers
    ORGANIZATIONS ||--o{ OPERATION_RECEIPTS : deduplicates
    ORGANIZATIONS ||--|| AUDIT_HEADS : serializes
    ORGANIZATIONS ||--o{ AUDIT_EVENTS : retains
    AUDIT_HEADS ||--o{ AUDIT_CHECKPOINTS : anchors
```

## Case lifecycle

| From | To | Guard and actor |
| --- | --- | --- |
| None | `open` | Canonical overdue account inserted or matched through intake. Exactly one case insert under its account key. |
| `open` | `in_recovery` | Authorized digital or field lane is accepted under current policy. |
| `open` or `in_recovery` | `paid` | Reconciled verified gateway posting settles remaining due, currency and case match, and no unresolved financial discrepancy exists. Supports settlement before a recovery action. |
| `paid` | `closed` | Authorized server resolution step rechecks linked verified settlement, zero due and operational closure rules. Write a separate audit event even if performed in the settlement transaction. |
| `paid` or `closed` | `in_recovery` | Verified reversal makes a collectible balance due again, reopening under current policy after reconciliation. Preserve historical payment, closure and correction events. |

Assignments, outstanding promises, default, dispute and hardship/payment-review holds are independently derived flags and workflow states. An on-time partial payment reduces due without moving the case to `paid`. Reopening starts the policy evaluation again and does not silently schedule contact. An unexpected overpayment, refund or account revision enters reconciliation. Non-payment administrative closure is outside the current case-status contract and requires user/lender clarification of PS p. 2.

## Queries, duplicate prevention and RLS

- Index tenant prefixes and referencing FK columns. Index open cases by org/status/version and joined portfolio/branch scope, DPD/risk scores by org/band/score with deterministic ID tiebreak, assignments by org/agent/end time, activities by org/case/time, promises by org/state/due time, disputes by org/status/owner, and payment events by provider IDs. Add city/state/time and latest-per-borrower indexes or scoped aggregate views only after measuring query plans.
- Normalize canonical source account IDs once using versioned rules compatible with lender IDs, retaining leading zeros when material. Use unique constraints and atomic upserts. Treat a moved account as the same account within its canonical namespace. Escalate contradictory source IDs and multiple-source collisions instead of merging heuristically. Keep row-level import outcomes inspectable.
- Treat subsequent lender-provided balances as time-stamped source observations. Reconcile source cutoffs against already-posted payments before applying any approved balance correction. Keep original opening amounts, adjustments and confirmed movements attributable. A source refresh cannot overwrite the ledger or settle a case.
- Lock the case plus affected principals in a consistent order per command. Critical writes atomically commit state, operation receipt, outbox and audit. Unique indexes remain the authority under concurrency. Use bounded retries for serialization or transient failures and a safe conflict response for stale versions.
- Enable RLS and explicit grants on exposed relations; private tables grant neither public schema access nor unrestricted client execution. Membership checks require active principal and matching scope at read time. Staff see safe projections by authorized portfolio, branch or current assignment. Borrower access joins through the explicitly linked authenticated membership and returns limited case, payment and receipt fields. Executive projections remain masked/aggregated. Grant writes via checked commands, with no browser direct writes to payments, audit, assignment, policy or approvals.
- Keep raw PII, provider bodies, location precision and sensitive notes behind restricted service DTOs. RLS filters rows; use separate tables, secured projections or safe server responses for columns. Realtime sends scoped invalidations, with reauthorization on refetch. Reviews include positive and negative SQL tests for all five roles, organization crossover, stale assignments and revoked memberships. See [SECURITY](SECURITY.md). [Supabase RLS documentation](https://supabase.com/docs/guides/database/postgres/row-level-security)
