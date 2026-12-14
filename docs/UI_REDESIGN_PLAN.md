# Recover-IQ — Phase 11 Complete Website UI/UX Redesign Plan

Status: approved for implementation on branch `phase-11/corporate-ui`.
Baseline: `phase-10/cloud-deployment` (`def4af5`).

## A. Project Understanding

### 1. Project Purpose
**Recover-IQ** is GPTwinners’ **Quasar 5.0 FinTech PS01** prototype: an AI-assisted, compliance-first, mobile-first **loan recovery management platform** for Indian banks and NBFCs. Its core thesis—*"One Case. One Trail. Full Visibility."*—replaces fragmented spreadsheets, disconnected call-centre/field trackers, and unverified payment updates with a **single portfolio-owned canonical recovery case per overdue loan account**, enforced at the PostgreSQL/RLS layer across all staff and borrower sessions.

### 2. Official Problem Statement & Traceability Scope
From `references/problem-statement.pdf` (FinTech PS01, physical pp. 1–5) and `references/submitted-ppt.pdf` (pp. 1–6), documented in [REQUIREMENTS_MATRIX.md](REQUIREMENTS_MATRIX.md):
- **Core Problem:** Lenders rely on spreadsheet-based allocation, delayed field updates, blind risk treatment, reactive compliance, inefficient travel/workload imbalance, and fragmented payment tracking.
- **Scope:** **63 requirement traceability items** = **24 official PS01 items** (`PS-01`–`PS-24`, covering all **17 labeled Essential Requirements** on physical PDF pp. 4–5 plus 7 prose/expected-outcome checks) + **39 submitted presentation commitments** (`PPT-01`–`PPT-39`).
- **The 17 Official FinTech Essentials (`PS-01`–`PS-17`):**
  1. `PS-01` Case Intake (canonical, duplicate-free, DPD preserved)
  2. `PS-02` Dynamic Explainable Risk Scoring & Priority Ranking
  3. `PS-03` Channel Decision (High risk -> Field Agents; Low risk -> Digital Self-Cure)
  4. `PS-04` Case Allocation (PIN, DPD bucket, proximity, performance, risk, workload balance, reassignment)
  5. `PS-05` Agent Mobile App (prioritized worklist, full case history, call/visit logs)
  6. `PS-06` Visit & Location Tracking (time + GPS stamp at check-in for manager verification)
  7. `PS-07` Digital Nudges (SMS, WhatsApp, email with secure payment links, frequency caps, quiet hours)
  8. `PS-08` Payment Collection (on-spot capture or secure link + instant digital receipt)
  9. `PS-09` Payment Confirmation (mark paid/closed only after gateway confirmation; zero duplicate posting)
  10. `PS-10` Promise-to-Pay & Escalation (track promises, auto-flag broken promises, route disputes)
  11. `PS-11` Manager & Executive Dashboards (collection rate, ageing, cost per recovery, agent performance, field activity)
  12. `PS-12` Offline Capability (weak-connectivity caching & safe reconnect sync)
  13. `PS-13` Simple Permissions (masked RBAC across Executive, L1, L2, Agent, plus Borrower portal)
  14. `PS-14` Audit & Compliance (every action logged; contact-time & fair-practice rules enforced)
  15. `PS-15` Configurable Default Classification (missed-EMI count/amount threshold)
  16. `PS-16` City & State Sentiment View (person, city, and state repayment mood)
  17. `PS-17` Borrower Note Capture (exact borrower words by typing or multilingual voice speech-to-text with timestamp)

### 3. Target Users & Five Role Matrix

| Role | Scope & Purpose | Permitted Actions | Strictly Restricted / Masked |
| --- | --- | --- | --- |
| **Executive** | Organization/portfolio leadership across granted branch–portfolio pairs | View KPIs (collection rate, opening/collected/outstanding INR, cost per recovered case, DPD ageing), agent rankings, regional sentiment (`regional_mood`), case directory & risk scores, masked case timeline | Cannot import CSVs, assign agents, edit/approve policies, log costs, trigger outreach, file/resolve disputes, or create payments |
| **L1 Manager** | Portfolio/region supervisor (2 peer L1 accounts per demo org for dual-control) | All Executive reads + CSV intake (`import_cases`), Digital Twin (`run_strategy_simulation` / `replay_strategy_simulation`), Policy proposals & independent peer approval (`propose_policy`, `approve_policy`), Learning & Rollback, Audit verification & checkpoint comparison, agent allocation + L1 override with reason, Compliance Firewall evaluation, cost capture, visit/mood/dispute/support reviews | Cannot self-approve own policy/learning proposals; cannot view raw encrypted `borrower_private` PII; cannot write directly to ledger or audit tables |
| **L2 Manager** | Branch/team supervisor within scoped branch–portfolio pairs | View scoped ranked queue & reports, assign/reassign recommended agents (no L1 override), evaluate Compliance Firewall, verify GPS visit evidence (`review_field_visit`), review repayment mood (`review_repayment_mood`), resolve assigned disputes (`resolve_dispute`), approve/decline support requests, capture simulation costs | Cannot access CSV intake, Digital Twin, Policies, Policy Learning, Audit chain page, or cross-branch cases |
| **Recovery Agent** | Field officer / assigned agent | View only currently assigned cases, ranked worklist, case history & risk reasons; prepare 8-hour offline field leases (`issue_field_lease`); capture offline AES-GCM encrypted notes/calls/GPS visits; record local voice drafts (local mode); evaluate Firewall on assigned cases; initiate payment intent; view own `field_performance` totals (no cohort rank) | Cannot view unassigned cases, cross-agent rankings, intake, policies, Twin, audit, or organization-wide reports |
| **Borrower** | Verified portal member (`portal_member_id`) | View own linked case(s), opening/verified/remaining INR balance, case history; create payment intents / Razorpay Test Mode checkout; view/print verified receipts; record promises-to-pay; file disputes; submit multilingual hardship support requests | Cannot see internal risk score, band, default flag, allocation, Firewall, internal notes, or other borrowers’ cases |

### 4. Existing Backend Architecture (Immutable in Phase 11)
- **Database:** PostgreSQL 17.12, 20 migrations, 42 public RLS-enabled tables, 2 security-invoker views (`case_directory`, `ranked_cases`), 40 security-definer RPCs, Realtime on `public.case_updates`, Edge Functions (`delivery-worker`, `razorpay-test`).
- **Authorized Readable Identifiers:** `organizations.name`, `branches.code`, `portfolios.code`, `agent_profiles.display_alias` (via `allocation_candidates` & `field_performance`). `loan_accounts.account_ref` and `borrowers.source_key` remain intentionally masked from browser SELECT grants.

---

## B. Current UI/UX Audit Summary

1. **Unused Design System Stack:** `shadcn` (`radix-nova`), `tailwindcss`, `lucide-react`, and `recharts` are installed, yet `src/components/ui/` is empty and `src/workspace.css` renders bare HTML controls.
2. **Inconsistent Shell:** `/` uses Tailwind (`AppLayout`), while `/sign-in` and `/{role}/*` use `.workspace` CSS with underlined links and unstyled buttons.
3. **Raw Database Identifiers & Technical Jargon:** Raw 36-char UUIDs displayed as primary labels (`Case <uuid>`, `Policy <uuid>`, `agent_id`, `org_id`); paise-denominated inputs (`Payment amount in paise`, `Cost in paise`); raw snake_case enum strings (`threshold_met`, `digital_first`); raw JSON `<textarea>` editors in `Policies` and `Learning`.
4. **Missing Role Dashboards & Monolithic Case Detail:** All staff roles land on a flat `RankedQueue` list; `/{role}/cases/:caseId` stacks 8–10 sections vertically; Agent `/visit` and `/notes` are buried mid-page below unrelated sections on 390px screens; `/executive/portfolios`, `/l2/assignments`, and `/l2/field` lack consolidated views.
5. **No Data Visualizations:** Zero Recharts charts exist across Reports, Digital Twin, Risk Scoring, or Regional Sentiment.

---

## C. Proposed Design System

### 1. Colour Palette (Corporate Banking & Government-Portal Simplicity)
- **Canvas (`--background`):** `#F8FAFC`
- **Card / Surface (`--card`):** `#FFFFFF`
- **Corporate Navy (`--navy`):** `#0F2744` (hover `#16365D`)
- **Trust Blue (`--primary`):** `#1D4ED8` (hover `#1E40AF`, tint `#EFF6FF`)
- **Text Primary (`--foreground`):** `#0F172A`
- **Text Secondary / Muted (`--muted-foreground`):** `#475569` / `#64748B`
- **Borders (`--border`):** `#E2E8F0`
- **Semantic Badges:**
  - Success / Verified / Low Risk: `#047857` on `#ECFDF5` (border `#A7F3D0`)
  - Warning / Medium Risk / Pending / Simulation: `#B45309` on `#FFFBEB` (border `#FDE68A`)
  - Danger / High Risk / Default / Blocked: `#B91C1C` on `#FEF2F2` (border `#FECACA`)
  - Neutral / Suppressed: `#334155` on `#F1F5F9` (border `#CBD5E1`)
- **Chart Series:** `#1D4ED8`, `#0F2744`, `#0D9488`, `#D97706`, `#DC2626`.

### 2. Typography, Spacing & Controls
- **Font:** `'Geist Variable', sans-serif`, `tabular-nums` on all INR currency, DPD, scores, and percentages; monospace reserved for verification hashes/codes.
- **Formatting Utilities (`src/utils/format.ts`):** BigInt-safe Indian currency formatting (`₹1,25,000.00`), exact rupee-to-paise integer string conversion (`paiseFromRupees`), deterministic readable short references (`CASE-XXXXXX`, `POL-XXXX`, `RCPT-XXXX`) with collision-aware disambiguation (`CASE-XXXXXX-YY` if short prefix collides in the visible set) and copyable full UUID preservation, and plain-English enum label mappers.
- **Responsive Shell:** Desktop Sidebar + sticky Topbar (with Organization name, Role badge, Mode badge, Membership switcher, Sign out) for Executive/L1/L2; Mobile-first Topbar + Bottom Navigation Bar for Agent & Borrower; `@media print` rules for clean receipts and reports.

---

## D. Complete Page-by-Page Redesign

1. **Public Homepage (`/`):** Corporate header, hero section with 5-stage recovery pipeline overview, 3 core differentiator cards, 5-role capability summary, and explicit synthetic/zero-PII prototype disclosure footer.
2. **Sign-In (`/sign-in`):** Branded centered corporate auth card on `#F8FAFC`, active mode indicator pill, email/password inputs with show/hide password toggle, accessible `role="alert"` error banner, and loading button state.
3. **Executive Portal (`/executive`, `/executive/cases`, `/executive/portfolios`, `/executive/reports`, `/executive/sentiment`):**
   - `/executive`: 4 live KPI cards (`operations_summary`), Recharts Open Case Ageing bar chart + table toggle, Regional Sentiment & Field Activity summary, and searchable/filterable `<h2>Cases</h2>` table.
   - `/executive/portfolios`: Branch & Portfolio comparison table + grouped Recharts bar chart derived from authorized `membership_scopes` + `operations_summary` per scope.
   - `/executive/reports` & `/executive/sentiment`: Detailed collection/cost analytics, agent leaderboard, and state/city sentiment cards with coverage bars and small-cohort suppression notices.
4. **L1 Manager Portal (`/l1`, `/l1/cases`, `/l1/intake`, `/l1/strategies`, `/l1/policies`, `/l1/learning`, `/l1/audit`, `/l1/reviews`, `/l1/support`, `/l1/reports`, `/l1/sentiment`):**
   - `/l1`: Operational + Governance KPIs, pending peer-approval/review alerts, recent batches summary, and searchable `<h2>Cases</h2>` queue.
   - `/l1/intake`: Scope picker, drag-and-drop CSV upload + sample CSV download, styled 20-row validation preview with INR column, batch history cards, and color-coded row disposition list.
   - `/l1/strategies`: Split assumptions panel + Recharts grouped recovery/cost comparison chart + 3 strategy comparison cards + frozen replay verification.
   - `/l1/policies`: Structured policy config editor (weights, thresholds, default rules, IST contact windows, caps, templates) preserving unknown JSON keys + expandable raw JSON mode + independent peer approval controls.
   - `/l1/learning`: 3-step retrospective evaluation & rollback workflow with structured/JSON candidate editor and metric delta cards.
   - `/l1/audit`: Hash-chain verification card + Ed25519 external checkpoint comparison form + filterable audit event ledger.
5. **L2 Manager Portal (`/l2`, `/l2/cases`, `/l2/assignments`, `/l2/field`, `/l2/reviews`, `/l2/support`, `/l2/reports`, `/l2/sentiment`):**
   - `/l2`: Branch triage KPIs, open escalations & workload summary, and filterable `<h2>Cases</h2>` queue.
   - `/l2/assignments`: Consolidated field-lane queue + agent workload matrix (`field_performance` + `ranked_cases`) for capacity triage and direct case assignment.
   - `/l2/field`: Consolidated branch GPS visit verification console combining `VisitMap` + filterable visit evidence review cards across visible cases (`activities` + `field_visit_reviews`).
   - `/l2/reviews` & `/l2/support`: Actionable triage cards for disputes, broken promises, and multilingual hardship requests.
6. **Unified Canonical Case Workspace (`/{role}/cases/:caseId`):**
   - Top financial & risk summary header (`CASE-XXXXXX`, status, opening/verified/remaining `₹`, DPD, priority score gauge, lane, default flag, live sync badge).
   - Role-tailored tabs on `/:caseId` (Risk & History, Allocation & Firewall, Field Evidence & Mood, Promises/Disputes/Support & Cost, Payments & Receipts).
   - Direct sub-routes (`/pay`, `/promises`, `/disputes`, `/support`, `/visit`, `/notes`) render focused, single-task workspaces with `<- Back to Case` breadcrumbs so mobile users never scroll past unrelated sections.
7. **Recovery Agent Portal (`/agent`, `/agent/cases/:caseId/*`, `/agent/sync`, `/agent/progress`):**
   - Mobile-first worklist cards with connectivity pill, quick actions (`Open`, `Visit`, `Note`), focused `FieldCapture` + `VoiceDraft` + GPS consent check-in, encrypted `SyncWorkspace` with lease expiry & single-tap `Sync now`, and personal `Field progress` KPIs.
8. **Borrower Portal (`/borrower`, `/borrower/cases/:caseId/*`, `/borrower/receipts/:receiptId`):**
   - Supportive account cards, focused rupee-based payment checkout/simulator, official printable bank-grade `Receipt` (`@media print` clean layout), and focused Promise, Dispute, and Support views.

---

## E. Implementation Sequence & Verification Plan

1. **Stage 1:** Tokens (`src/index.css`), shadcn/ui primitives (`src/components/ui/*`), formatting & policy utilities (`src/utils/format.ts`, `src/utils/policySchema.ts`), shared feedback components.
2. **Stage 2:** Public Home (`/`), Login (`/sign-in`), and Role-Adaptive `AppShell`.
3. **Stage 3:** Role Overview Dashboards (`/executive`, `/l1`, `/l2`), Searchable Queues, `/executive/portfolios`, `/l2/assignments`, `/l2/field`.
4. **Stage 4:** Unified Tabbed Case Workspace + Focused Sub-routes.
5. **Stage 5:** Governance & Analytics (`Intake`, `Strategies`, `Policies`, `Learning`, `Audit`, `Reviews`, `Support`, `Reports`, `RegionalMood`).
6. **Stage 6:** Mobile Field, Offline Sync, Borrower Portal & Official Printable Receipt.
7. **Stage 7:** Update Playwright UI selectors where improved (keeping all business/security assertions intact), run `typecheck`, `build`, `build:local`, `build:hosted`, `test:integration`, `test:phase5`–`phase9`, `test:browser:all`, plus desktop/tablet/mobile & accessibility checks.
8. **Stage 8:** Capture before/after screenshots, update `docs/PROGRESS.md`, commit and push `phase-11/corporate-ui`.

The [Phase 11 implementation report](PHASE_11_REPORT.md) records the implemented route checklist, design and workflow corrections, and location of the local visual evidence.
