# Security, privacy and responsible recovery

## Phase 10A cloud boundary

The public Phase 2 Auth settings reported signups enabled during preflight. The approved change turned off public signup and verified the new setting before provisioning the synthetic demo. The Vite hosted profile uses only the publishable key, with administrative PostgreSQL and Edge credentials confined to the operator or server environment. Demo users each have a generated password in the ignored operator directory.

The deployed `delivery-worker` rejects requests without its private worker token. The active Cron job retrieves that token from Supabase Vault. All enabled messaging adapters run locally within the simulation, and settlement uses the signed synthetic ledger. Owner approval, encrypted backup and a migration dry run preceded remote writes. [Cloud database gate](DEPLOYMENT.md#phase-10a-cloud-database-gate)

## Phase 8 boundaries

Simulations use scoped snapshot facts and have no operational command capability. Borrower support preserves the submitted language and original text, and a different manager must approve any visible support option. Approved mood labels and hardship facts stay out of scoring. The model's audio worker listens on IPv4 loopback and uses the authenticated browser's own case access. It returns a draft, with human review before saving. Raw audio is temporary, and only the reviewed note is retained.

Ed25519 checkpoint verification is independent of the database when the operator uses a separately trusted public key and protects the old signed manifest. A local operator with control of both the database and signing storage can defeat that independence. The browser only compares the chain prefix.

## Phase 7 payment and live data controls

The browser creates intents and reads scoped results. Only the private local verifier posts credits or refunds after HMAC verification, binding the intent, amount, currency, effective time and provider identities. The simulator signing secret lives outside the public API schema. Direct browser updates to case status and ledger records remain denied. Reconciliation work surfaces signed discrepancies for scoped managers.

Realtime publishes a relation containing tenant, case ID and revision, guarded by current case visibility. Restricted subscriptions were tested with separate authenticated tenants. Periodic scoped reads also detect stale views after disconnect or access changes. The simulator signer and database are under the same development operator's authority. Provider-signed evidence in a separate trust domain remains pending.

## Phase 6 offline and borrower controls

The app encrypts each offline packet with AES-GCM and binds scope, record ID and expiry as authenticated data. The browser keeps the key in the current tab's session storage. A saved case contains its ID, DPD and eight-hour server lease. Expired packets are removed when the store opens, and sign-out removes the current tab's field key and data. Browser script access while the active session is compromised remains a risk.

A field lease pins the current assignment and case version. The server checks both again on replay. Device positions are rounded to two decimals, recorded with device-reported accuracy and collected only when separate synthetic location permission exists. Visit records can be saved without position. Borrower requests use explicit portal linkage, manager resolution checks the assigned owner or scoped L1, and text stays outside the hash chain.

## Phase 5 enforced controls

- Current agent case access comes from the single open assignment. Reassignment immediately changes subsequent reads and action authorization. The upgrade copied Phase 4 assignments before dropping the legacy column.
- Only an active L1 with the exact scope can propose or approve a synthetic policy. Approval checks for a distinct reviewer, a current base and a valid expiration. Client roles have no direct mutation grants for intelligence, audit, assignment or contact evidence.
- The Firewall matches case, membership, policy, contact permission, purpose, approved template, local hours, rolling caps and an operation UUID. Reservation and job creation commit together. The local worker rechecks the dispatch gates and requires the same policy revision. An active hold routes to review.
- Audit contains opaque IDs and enumerated results. L1 reads scoped events and an organization-level verification summary. Local verification detects changed events, sequence gaps and broken links relative to the stored head. A privileged database writer can rewrite both the chain and the head. Independent anchoring is pending.
- On the tested Windows workstation, `npm run demo:start` set explicit IPv4 loopback bindings for the API and database. Its temporary Docker bridge uses a local named pipe on Windows or a Unix socket on other platforms and closes after startup.

## Phase 4 enforced controls

The browser uses Supabase email/password Auth with session restoration, token refresh and explicit sign-out. Public signup is disabled. Account setup verifies an administrator-issued invite and updates that identity’s password using a temporary Auth session. No membership is created by setup. The sign-in role and stored membership choice select among active rows returned for the signed-in subject. RLS and the intake RPC independently recheck access on database requests, including requests using an existing session after revocation. [Provisioning procedure](DEPLOYMENT.md#invite-based-account-setup)

| Actor | Permitted case data and actions |
| --- | --- |
| Executive and L2 | Read the case projection and intake event timeline in granted branch/portfolio pairs. |
| L1 | The same scoped reads, plus import and inspection of batch summaries and row outcomes in those scopes. |
| Agent | Read the current assigned cases and their intake timelines. |
| Borrower | Read cases and timelines for accounts linked through their own portal membership. |

All 13 tenant tables have RLS. Client roles have no direct table write grants. Protected borrower records have no client read grant. Loan-account reads have both column restrictions and case visibility checks. The case directory preserves the caller's permissions. Fixed-search-path database helpers derive identity from `auth.uid()`. The privileged import function locks and verifies the active membership and scope before writing. It stores safe row outcomes and excludes raw CSV records. Direct REST denial, revoked-session reads/writes, role escalation attempts and isolation were exercised with independent authenticated sessions. See [Phase 4 acceptance evidence](PROGRESS.md#acceptance-evidence).

The local seed is the administrative boundary. It obtains the service credential from the running local CLI stack and targets the named local database container. It generates a random demo password and a separate AES-256-GCM fixture key. These remain in ignored files. Only loopback URL and publishable key enter Vite's development environment. The service worker caches app assets. Case data requires an authorized online request.

### Local demo limitations

Use fictional data on a trusted development host. The Windows Docker Desktop verification showed wildcard listeners for ports 55321 and 55322, including after restarting with a dedicated bridge configured for loopback. Restrict inbound access with host networking/firewall controls before running on a shared network. Verify the actual listeners after starting the stack. [Supabase local network guidance](https://supabase.com/docs/guides/local-development)

The stack uses local HTTP and shared synthetic passwords. Browser sessions persist in the browser profile. A revocation takes effect on the next database request, while an already-rendered screen can still display its last response. Production onboarding, individual credential management, MFA, encryption-key rotation, retention, session/cache invalidation and independent security review remain pending.

## Phase 3 target controls

The sections below describe the broader target design, including later collection, payment and audit features. Deployment, approved lender policies and compliance sign-off are separate gates.

## Identity, session and authorization

- Use Supabase Auth with protected staff onboarding and verified borrower invitation/account linkage. Server-side authenticated membership assigns role and scope. A browser role flag or self-editable profile field grants no privilege. Use synthetic staff and borrower identities for demos and a verified synthetic test contact path. Provide explicit sign-out and scope switch.
- Enforce active membership and RLS on every request. The organization and role come from authenticated membership and resource ownership. For borrower invitation and short-lived payment links, use high-entropy opaque, revocable identifiers constrained to operation and case. Apply replay, expiry, rate and identity checks without revealing account existence.
- Verify JWT integrity, issuer, audience, expiry and subject for app routes. Rate-limit auth and expensive commands, sanitize redirects, use HTTPS, bound request/body/file sizes, allowlist origins and safe HTTP methods. Where cookie sessions exist use Secure, HttpOnly and SameSite plus CSRF checks appropriate to credential flow. Use re-authentication or stronger step-up for sensitive approvals when configured.
- Recheck authoritative permission for privileged mutation and field reveal. Separate policy proposer and approver. Log enrollment, invitation use, scope grants/revocations and sensitive access. Use prompt token expiry, explicit logout and scope revocation and block stale subscriptions/caches on reconnect. Provision initial demo role grants through approved administrative setup.

## Permissions matrix

All staff scope conditions apply in addition to organization matching. “Read” means the approved masked projection by default. Full sensitive fields require a purpose-specific server response and logged access.

| Capability | Executive | L1 Manager | L2 Manager | Agent | Borrower |
| --- | --- | --- | --- | --- | --- |
| Portfolio/branch dashboards and reports | Scoped aggregates and masked drill-down | Scoped portfolio and region | Branch/team only | Own progress/eligible leaderboard | Own case summary |
| Case timeline and recovery history | Scoped masked audit/summary | Scoped case access | Scoped case access | Current assigned case and permitted evidence | Own borrower-facing history |
| Ingest lender records | View scoped intake outcomes | Approve/perform or provision partner scope | View errors for scoped remedial work | No ingestion privilege | No ingestion privilege |
| Assign/reassign/adjust workload | View aggregates | Scoped cross-branch decisions | Scoped branch/team decisions | View own assignments | No assignment visibility |
| Field check-in, visit/call notes, file capture | Masked evidence level summary | Scoped evidence review | Scoped evidence review | Capture on active assignment under policy | Submit own support/dispute evidence via portal |
| Start compliant contact | Review governance | Approve scoped policy and exceptions in policy model | Schedule/manage permitted work | Request eligible contact for assigned case | Modify permitted preferences and request help |
| Payment checkout and receipt | Masked financial reporting | Reconcile exceptions | Inspect scoped posting/receipt state | Initiate hosted checkout/link for assigned authorized case | Start own payment and view own verified receipts |
| Mark verified payment or close | Read resulting state | Request scoped reconciliation | Request scoped reconciliation | View authoritative status | View authoritative status |
| Promise, dispute and hardship | Aggregates | Decide escalated/high-impact options | Review scoped proposals and resolve permitted disputes | Capture, follow up and see decision | Create own promise, dispute or support request |
| Policy and learning versions | Observe rollout/metrics | Propose or independently approve scoped version | Suggest and review evidence; submit proposals | Supply evidence via outcomes | No policy administration |
| Audit and export | Scoped masked oversight/export | Scoped verify/export | Scoped case decisions and compliance evidence | Own relevant action decisions | Own receipts and permitted events |

Verified payment state changes are reserved to authenticated provider ingestion and the transactional reconciliation service. Approval status, role, client callback or receipt UI never bypasses that service.

## Isolation, data and secure API design

- Use composite same-organization constraints at every relationship and enable RLS with explicit grants on exposed tables and views. Reusable membership helpers must use fixed search paths, minimal execution privileges, and trusted scope. Test normal RLS roles as their own principals. Protected columns live in private tables or masked DTOs; RLS does not redact columns. Queue delivery and provider routes use isolated server capabilities, including explicit tenant/merchant maps.
- Protect exact location, identity, notes/audio, gateway metadata and private attachments. Use TLS, provider-at-rest encryption and application-envelope encryption for sensitive fields/objects where needed, with managed secrets, nonces and versioned keys. Keep key access separate from content stores. Encrypt offline under the policy below. Use signed, short-lived, purpose-specific file access checked against tenant relations. Store digests and scoped evidence pointers in audit output.
- Keep only the minimum synthetic data required for the demo. Set retention, audit retention and access rules through lender approval. Record fields held under an authorized hold and make deletions/redactions traceable without retaining private content in immutable audit. Wipe expired local data and queued audio. Never include production secrets, raw webhooks, precise personal location, provider keys or unsanitized narrative in public logs, demos or code.
- Validate schemas and ranges, cap CSV rows and upload sizes, escape spreadsheet formula prefixes on exports, treat transcriptions and partner data as untrusted, and safely render user input. Rate-limit by principal, org and route and require idempotency on retries. Configure security headers and CSP for necessary asset sources. Use sanitized reason codes and correlation IDs. Send aggregates under privacy thresholds.
- Realtime notifications are scope-limited invalidations. Refetch masked state with fresh checks and handle revocation while notifications may still be in flight. Keep raw tables, note content, contact details and financial evidence out of broadcasts.

## Payment gateway trust and replay protection

1. Bind server-created intent to organization, case, mode, merchant, amount and currency. The client uses hosted checkout and sees a pending state after any browser callback. Agent screens never collect raw payment credentials.
2. Bound and read exact raw webhook bytes. Verify `X-Razorpay-Signature` with server-held environment-specific secret and HMAC-SHA256 using a timing-safe comparison before accepting/parsing the payload. Plan rotation handling for valid provider retries. Restrict event types and verify merchant, mode, IDs, capture outcome, amount and currency against the recorded intent. Treat transport and checkout signatures as separate verifications. [Razorpay webhook verification](https://razorpay.com/blog/payment-gateway-webhooks-india/)
3. Deduplicate the ingress by provider/mode/merchant/event ID and verify the digest on repeat. Use a distinct ledger identity for underlying financial movement to handle several events for one capture. Lock intent and case, atomically record evidence/posting/receipt/outbox/audit and update status only from reconciled balance. Acknowledge only after durable acceptance or durable recorded replay. Authenticated mismatches enter reconciliation, never close cases. Monitor safe rejection counters and delivery health.
4. Handle out-of-order events, partial/EMI, overpayments, failed test payments and reversals. An authorized review may fix linkage with evidence and audit, while settlement still requires verified financial evidence. Sandbox and simulator keys, routes, tenant state and receipts stay isolated from live modes. Verify invalid signature and mutated raw body, duplicate event and different event for identical capture, mismatched case/amount/currency, concurrent delivery, rollback, partial and refund cases.

## Offline privacy and audit

- Cache minimized masked fields and short-lived authorized snapshots in Dexie only. Protect queued evidence using authenticated encryption such as AES-GCM with a fresh nonce, versioned key and context bound to org, user, device, record type and schema. Wrap key material under a scoped session/offline unlock mechanism, avoid co-locating exportable plaintext keys with ciphertext, and explicitly test logout, expiry and replay. Browser storage and encryption cannot protect an unlocked compromised browser; use CSP, device locks and minimal caching. Require online access for sensitive views where a safe offline key/expiry model is unavailable.
- Avoid authenticated media, private API and location tile precache. Expire and purge data on role changes/revocation at next contact or earlier lease expiry, clear caches on logout/user switch, and prevent cross-account replays. Scoped receipts confirm authoritative sync. Lost-device handling relies on lease expiry and revocation; remote purge while fully offline is inherently unavailable.
- Append audit for accepted/denied contact, assignments, note accesses, approvals, ledger transitions, provider ingestion and privileged changes. Hash canonical events with SHA-256 and a locked per-org chain head. Restrict update/delete and checkpoint via independently controlled signed manifests. Show scope and confidence of verification, with explicit local-only or anchored state. Immutable entries contain opaque IDs and redacted metadata.

## Configurable compliance and responsible recovery

- Version quiet hours, cap windows and channel budgets, notices, consent/opt-out evidence, allowed templates/recipients, permitted actions/visits, hold rules and review routing per policy scope and effective time. Require documented lender authorization. Enforce at scheduling and dispatch. Missing or conflicting context triggers safe review without delivery. Test boundary times and decisions across channels and concurrent attempts.
- Give borrowers clear support/dispute entry points, receipts, progress visibility and accessible language options. Treat financial distress as support context. AI advice is bounded and reviewable. Suppress sensitive attributes, mood-based targeting and inferred legal conclusions. Keep handwritten/typed words, transcript and generated metadata distinct.
- Explain prototype mode, simulated contact and payment provenance. Deck references to RBI, CERT-In and DPDP are prompts for applicability review. Obtain a separate legal/compliance assessment for current requirements before any real pilot. Avoid invented contact windows, retention rules, certification claims or vendor security claims.

Verification includes all actors in two independent organizations, no-membership and deactivated principals, identity or scope tampering, audit access, offline revocation, abusive API requests and payment replay. See [REQUIREMENTS_MATRIX](REQUIREMENTS_MATRIX.md) and [IMPLEMENTATION_PLAN](IMPLEMENTATION_PLAN.md).
