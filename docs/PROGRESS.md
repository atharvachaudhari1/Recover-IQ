# Phase 3 progress

Review date: 2026-12-12. Phase 3 defines development specifications and acceptance evidence. The Phase 2 baseline commit is `ff17598eeb4d5d1000fe8a493bbc4cd7ec1be3ae`.

## Completed milestones

| Milestone | Evidence |
| --- | --- |
| Phase 1 — frontend foundation | React/Vite/TypeScript, Tailwind/shadcn, React Router, single landing route, existing UI and integration dependencies and Workbox app-shell build. |
| Phase 2 — Supabase connectivity and repository | Lazy typed client with URL and publishable-key validation; ignored local environment and placeholder example; successful read-only SDK Storage and Auth settings HTTP 200 in Phase 2; main branch pushed and verified at Phase 2 baseline. The public schema type is empty and migration/Edge directories contain tracking markers. |
| Phase 3 — architecture and traceability | Visually reviewed physical FinTech pp. 1–5 of the official pack and all six deck pages, including the embedded architecture, business canvas and impact graphics. The two PDFs are local-only. Ten Markdown documents record 63 trace items, 37 proposed tables and 31 application pages including the existing landing route. |

## Current verification

- Phase 3 `npm run build` completed successfully with Vite 8.4.2 and Vite PWA 2.0.0. TypeScript build passed and Workbox emitted the generated worker with 14 entries. The prior Phase 2 browser check verified dev and production-preview rendering and app-shell offline reload; that is historical evidence.
- Phase 2 checks verified clear configuration errors for missing values, unsupported URL configurations and server-only keys. The Supabase REST schema root returned its expected restricted status with a publishable key. Phase 3 did not repeat hosted Supabase calls.
- `git check-ignore` confirmed both reference file paths match `/references/`; `git ls-files -- references` returned no tracked PDFs.
- The documentation check passed for source hashes/page locators, all 17 official essentials and seven pilot-target values, unique trace/test IDs, links and anchors, route counts, the ER entity inventory and Markdown hygiene.
- Product-level test suites in the implementation plan are proposed. No metrics, capacity, independent compliance status or pilot outcomes have been measured or achieved in Phase 3.

## Pending features and known issues

| Area | Current gap |
| --- | --- |
| Platform | Auth, role screens, protected APIs, migrations, RLS, subscriptions, analytics and recovery workflow are pending. Only the public landing page and PWA shell render today. |
| Integration | Razorpay Test Mode, messaging sandboxes, Vercel demo deploy, OpenStreetMap view, optional Gemini, local speech worker and offline data workflows require implementation and validation. |
| Evidence | The official pack contains expected outcomes and essentials but no scoped scoring rubric. Deck projections and financial estimates await verification. Source ambiguities are listed in [PROJECT_SPEC](PROJECT_SPEC.md#source-gaps-and-design-resolutions). |
| Privacy and policy | Lender-approved policy values, contact basis, notices, retention, language coverage, scope-role assignments and reconciliation rules are needed before any live pilot. The prototype uses synthetic data only. |
| Engineering risk | Untrusted network, delayed webhooks and inaccurate GPS, replays and reassignment, tenant/time-zone policies, language quality, quota limits and audit anchoring all require verification beyond the foundation. |

## Architectural decisions

- Make the portfolio-owned case canonical per normalized account identity. Preserve confirmed partial credit and use gateway reconciliation for final status.
- Keep TypeScript/React/PWA and Supabase. Use narrow Edge commands, transactions, RLS, scoped DTOs, versioned policies, a database outbox and scoped Realtime invalidation.
- Keep offline data minimal and encrypted with explicit expiry and replay receipts. Allow offline capture and require server authorization for new external actions. Keep primary evidence and derived assessments separate.
- Prefer explainable deterministic algorithms and human approval for learning and material hardship decisions. Run sandbox providers and deterministic simulations through shared safety invariants with mode-specific credentials and UI labels.

Next phase: implement and test tenant membership, RLS, canonical intake and one shared case across separate sessions on a local synthetic Supabase database before adding collection actions.
