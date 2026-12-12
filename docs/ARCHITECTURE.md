# Proposed system architecture

## Implemented transaction and rehearsal paths

Local PostgreSQL issues checkout intents and accepts events only from the private HMAC verifier. Posting, receipts, case balance, promise reconciliation and the audit entry commit atomically. A scoped revision message tells clients to retrieve fresh authorized state. Modeled strategy results use a frozen read projection and a simulation table. Their estimates never enter the ledger, dispatch outbox or reporting totals.

The optional speech process runs on the same workstation through a loopback-only endpoint. It reuses a browser session to check current access and returns a draft for human review. Support options, mood labels and candidate policies require recorded human decisions. Local audit verification and signed checkpoint verification have separate trust inputs.

## Phase 5 transaction paths

Intake and trusted input updates trigger PostgreSQL scoring. A policy approval activates one branch/portfolio revision, appends audit evidence and reassesses its cases. React reads a security-invoker ranked projection and authorized history.

Assignment uses the same tenant transaction lock as intake. It rechecks candidate capacity and scope, closes the prior assignment and advances the case version. Agent RLS checks the current assignment history row. Contact requests reserve borrower capacity with a receipt and job in the same transaction. The simulation worker takes the same lock before checking current rules and recording its result. Per-tenant audit-head row locks serialize sequence and hash updates. Later Edge and provider adapters are described below.

## Baseline and boundaries

Today the repo contains React, Vite, strict TypeScript, Tailwind/shadcn, React Router, a working single landing route, a typed lazy Supabase client, and a Workbox app-shell PWA. Recharts, Leaflet and Dexie are installed dependencies. PostgreSQL migrations and Edge Functions are empty directories with tracking markers. Build, live project SDK reachability and application functionality are separate evidence. See [PROGRESS](PROGRESS.md).

```mermaid
flowchart LR
    Lender["Synthetic lender CSV or partner API"] --> Intake["Validate and normalize intake"]
    Staff["Staff PWA and borrower portal"] --> Auth["Supabase Auth and scoped reads"]
    Auth --> Db["Supabase PostgreSQL and RLS"]
    Staff --> Api["Authenticated Edge REST commands"]
    Dexie["Encrypted Dexie drafts and outbox"] <--> Staff
    Intake --> Api
    Api --> Tx["Authorized PostgreSQL transactions"]
    Tx <-->|"case, policy, action, payment, audit"| Db
    Tx --> Models["Rules and reviewed AI suggestions"]
    Tx --> Outbox["Durable jobs and policy recheck"]
    Outbox --> Providers["Sandbox providers and simulated adapters"]
    Providers --> Verify["Signed test payment webhook"]
    Verify --> Tx
    Tx --> Notify["Private Realtime invalidations"]
    Notify --> Staff
    Db --> Analytics["Scoped aggregates and Digital Twin snapshots"]
    Analytics --> Staff
```

## Application layers

- **Frontend** uses React Router layouts for staff roles and a separate borrower area, shadcn/Tailwind accessible controls, Recharts with table alternatives and Leaflet for authorized branch activity/map views. Pages consume feature services and return masked typed DTOs. Preserve the public landing and scaffold. Keep offline code within `src/offline`, shared types in `src/types`, service adapters in `src/services`, and feature UI in the existing page/component folders.
- **Identity and data** use Supabase Auth principals, active database memberships, roles and scopes and RLS-backed safe reads. Edge Functions verify JWTs for app actions and authorize with current membership. Privileged provider ingress and background workers use narrower server-side capabilities with explicit organization validation. Every protected browser mutation passes through the command layer.
- **Transactional core** uses PostgreSQL to enforce identity, scope, valid transitions, idempotency and financial reconciliation. Use checked SQL procedures for multi-row commands. Use a single transaction to persist state, audit and outbox, with service-role capabilities kept server-side and callable procedure privileges explicitly restricted. Apply migrations locally and regenerate database types before consuming them.
- **Intelligence** separates scoring, allocation, Twin, hardship, sentiment and learning. Store inputs, policy/model version, reason codes and accepted outputs. Deterministic local rules remain the baseline. AI may assist with text extraction/tag review or generate draft explanations within a structured allowlist. Assignments, repayments and policies remain accountable to explicit rules and human decisions.
- **Operational integration** uses a transactional outbox and bounded leased workers. Provider calls occur outside long database transactions. Store provider-facing keys, outcomes and attempt counts. When an attempt's outcome is uncertain, reconcile it by provider reference before retrying delivery. Use the same command paths for labeled simulations.

## REST contracts

The paths below are logical versioned routes behind Edge Functions in the proposed design. Ship small typed DTOs. Return a safe error code, message, correlation ID and actionable retryability. Use `401` for missing/stale authentication, `403` for known unauthorized actions, consistent opaque `404` for out-of-scope resources, `409` for conflicts/idempotency mismatches, `422` for invalid domain inputs and `429` for bounded traffic. Return `202` for queued work with a pollable status. Pagination uses an opaque cursor and capped page size.

| Logical route | Contract and authority |
| --- | --- |
| `POST /v1/intake/imports`, `GET /v1/intake/imports/:id` | Scoped import and dry run for batch or lender API. Validate shape, bounds, schema version, identity, source sequence and currency. Return row outcomes and canonical case references visible to that principal. |
| `GET /v1/cases`, `GET /v1/cases/:id`, `GET /v1/cases/:id/timeline` | Scoped list/detail, case version, score reasons, permitted next actions and redacted events. Keyset sort includes stable ID. |
| `POST /v1/cases/:id/assignments`, `POST /v1/cases/:id/actions` | L1/L2 assignment and checked action orchestration. Include expected case version where state-dependent. Respond with policy decision, action status and authoritative identifiers. |
| `POST /v1/cases/:id/activities`, `POST /v1/cases/:id/notes`, `POST /v1/cases/:id/attachments` | Authorized activity and transcription workflows, then signed upload with size/type and confirmation. Keep typed original words, device evidence and acceptance timestamp. |
| `POST /v1/cases/:id/promises`, `POST /v1/cases/:id/disputes`, `POST /v1/reviews/:id/decisions` | Validate role, displayed terms and current state. Route owner/escalation and store decisions and evidence. |
| `GET /v1/borrower/cases/:id`, `GET /v1/borrower/receipts/:id` | Authenticated case ownership, opaque URL identifiers and minimal DTO. The permitted borrower payment, promise and dispute commands reuse the checked domain services. |
| `POST /v1/cases/:id/payment-intents`, `POST /v1/webhooks/razorpay` | Initiate authorized hosted checkout/link and ingest signature-authenticated provider evidence. Confirm through transactional state reconciliation. Browser receives only safe checkout and receipt metadata. |
| `POST /v1/sync/operations`, `GET /v1/sync/changes` | Bounded operation batches with per-item receipts and dependency outcomes. Changes cursor covers accessible case versions and assignment revocations. Expired cursor triggers a scoped rebuild. |
| `GET /v1/analytics`, `GET /v1/leaderboard`, `POST /v1/simulations` | Bounded scope and query window, denominator and evidence metadata, comparison outputs explicitly labeled simulation. |
| `POST /v1/policies`, `POST /v1/learning-proposals/:id/decisions`, `GET /v1/audit` | L1 draft/review/activation and scoped safe audit verification. Require approval separation and explicit version with reason. |

Use operation ID and canonical request digest for every retryable mutation. A replay with the same actor, ID and digest reuses the result after current access is checked. A different digest under the same ID is a conflict. Authority is derived from the principal and verified resource. The case version is a concurrency guard, especially after reassignment, settlement or policy changes. Processor clocks and balances come from the source of truth.

## Flow and Realtime

1. Intake resolves lender identity namespace, normalizes records, deduplicates by scoped account identity, then appends the audit entry and creates one case. Relevant accepted updates trigger scoring and configurable classification. Ranked projections include reasons. Field and digital lanes consume the same case version.
2. Managers compare Twin scenarios using a frozen cohort and assumptions. Assignment commits only after current scope, workload, risk, availability and policy checks. Staff may request nudges/visits. The Firewall reserves caps atomically and rechecks at dispatch. Denials create audit entries and appropriate work items.
3. Field evidence and digital results update the same case. Payment initiation and evidence are separate. In one verified settlement transaction, reconcile identifiers, amount and currency, insert an idempotent ledger posting, update balance/status and queue receipt. A scanner derives promised, broken or routed work from server time and net confirmed postings.
4. Realtime publishes minimal private invalidations after commit. Topic access follows organization and case/portfolio subscription scope, with revocation or token expiry handled explicitly. Payloads carry an opaque resource ID, entity type and revision only. Clients refetch authorized projections and discard old versions, deduplicate hints, and mark stale/offline. Use brief bounded polling when subscriptions disconnect. Test reconnect, missed notifications, reassignment and unauthorized topic joins. [Supabase Realtime authorization](https://supabase.com/docs/guides/realtime/authorization)
5. Build reporting from accepted activity, payment postings, costs and categories with explicit scope/denominators. The learning loop trains or evaluates candidate policies on frozen synthetic or approved datasets, then routes to review. Activation emits a version change and queues bounded refreshes.

## Device data and safe synchronization

- Workbox precaches only shell and static assets. Authenticated requests, receipts, API responses, private media and maps are outside the app-shell cache. The production service worker is currently app-shell only. Future updates must preserve outbox data and handle queued-operation schema migration before activation.
- Dexie stores authorized minimal masked snapshots and encrypted drafts per organization, principal and device. Use server-authorized, time-limited offline access, with explicit logout/role-switch purge and bounded expiry. Uncached cases and revoked or expired access require a connection. No privileged tokens, full identity data or gateway response bodies belong in Dexie.
- Queue client UUID, case ID, operation type, observed time, expected case version, local dependencies, redacted payload and schema version. Write the draft and operation together in Dexie; retry with original ID using bounded backoff. Replay in dependency order per case after session revalidation. A successful acknowledged receipt removes or archives the draft safely. Partial success affects only accepted operations.
- Offline field use captures evidence and draft activities from a permitted or already initiated action. It cannot authorize new contact, issue payment links, change authoritative case state, or sign a payment as verified. Recheck ownership, device lease, resource state and policy on sync. Allow append-only activities after version changes only when eligibility still holds, otherwise route to explicit review or reject. Show pending work and reason codes rather than auto-overwriting server state.
- Capture available GPS locally with accuracy and time; use one deliberate check-in. GPS denied/unavailable remains visibly unverified. Keep voice clips bounded and encrypted, transcribe locally when prepared or after reconnect with an approved local worker, and retain typed input as fallback. Treat offline GPS and offline map imagery as separate capabilities.

## Integrations and failure behavior

| Dependency | Phase 3 evidence and intended mode | Failure behavior |
| --- | --- | --- |
| Supabase project | JS connectivity verified in Phase 2 through a read-only SDK call. Auth, schema, RLS, Realtime, Edge Functions and Storage policies are proposed for the feature build. | Local Supabase for tests/rehearsal, reconnect and replay for transient outages. Block critical mutations while the authority is unavailable. |
| Vercel | Proposed for eligible zero-cost static demo deployment with SPA rewrites. Verify current eligibility and quota before deployment. Institutional rollout needs a suitable account and review. | Local Vite preview and a locally orchestrated rehearsal. [Vercel Hobby plan](https://vercel.com/docs/plans/hobby) |
| Razorpay Test Mode | Planned real sandbox transport with synthetic data. Provider test funds and receipts labeled as test. | Deterministic signed-event simulator on a separate endpoint/credential namespace marked simulated. Both paths enforce signature, idempotency and balance rules; on outage keep cases pending. |
| WhatsApp Cloud API Test, SMS and email | Proposed WhatsApp test sender with authorized test recipients and permitted templates. SMS/email and unavailable WhatsApp transport can use labeled test outboxes with no real delivery. | Preserve idempotency, policy and delivery status; show simulated, retryable or failed with mode labels. |
| Gemini API | Optional proposed server-side AI adapter, currently unverified. Use only allowed de-identified synthetic prompts under free-tier terms and quota. | Output schema validation, language rules or manual review; record actual provider and model version. [Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing) |
| Faster-Whisper | Planned local processing for synthetic multilingual speech. Use a small model and bounded clips after benchmarking nominated devices/languages. | Local laptop worker/queued job and editable typed input with provenance. Keep original words separate from translation or generated summaries. |
| Leaflet, OpenStreetMap, Geolocation | Leaflet installed. Planned browser geolocation and online map tiles with attribution and provider terms checked. | Accessible field list, synthetic PIN/location hints and coordinate evidence without a map. No offline prefetch of public OSM tiles. [OSM Tile Usage Policy](https://operations.osmfoundation.org/policies/tiles/) |

Free-tier operation requires quotas, payload limits, disabled live providers and a tested local fallback. Operations should expose queue age, failure rates, duplicate events, invalid signatures, dropped subscriptions and audit verification results with appropriate privilege. Use staged rollout from one branch to multiple branches with access isolation and measured capacity before production claims.
