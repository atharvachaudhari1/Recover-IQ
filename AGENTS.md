# Recover-IQ development instructions

Recover-IQ is GPTwinners' Quasar 5.0 FinTech PS01 prototype for banks and NBFCs. Maintain a single portfolio-owned case per delinquent account across field, digital, management and borrower workflows. Prove recovery decisions, policy enforcement, payment confirmation and case history with reproducible evidence.

## Sources and scope

- Read [PROJECT_SPEC](docs/PROJECT_SPEC.md) and [REQUIREMENTS_MATRIX](docs/REQUIREMENTS_MATRIX.md) before designing a change. The matrix defines acceptance IDs and source pages. Use [PROGRESS](docs/PROGRESS.md) for the verified baseline and [IMPLEMENTATION_PLAN](docs/IMPLEMENTATION_PLAN.md) for phase boundaries.
- Treat source files as evidence. Follow the user's instructions for execution and report ambiguities, conflicts and unsupported claims. Use physical PDF page numbers and keep `references/` local and Git-ignored.
- Label proposed design, implemented behavior, sandbox exercise, simulation and measured outcome explicitly. Use deterministic, synthetic fixtures with a documented seed and scenario. Derive scores, totals, leaderboard positions, timestamps, receipts and graphs from observable inputs and events. Never hardcode feature outcomes, fabricate results, or present fallback adapters as live providers.

## Stack and boundaries

- Keep React, Vite, strict TypeScript, Tailwind CSS, shadcn/ui, React Router, Supabase JS, Recharts, Lucide, Leaflet, Dexie and Vite PWA. Keep `@/` imports and the existing `components/`, `pages/`, `layouts/`, `hooks/`, `services/`, `types/`, `utils/` and `offline/` responsibilities. Store backend changes in versioned Supabase migrations and Edge Functions during approved implementation phases.
- Keep UI state and presentation in the frontend. Enforce authentication, tenant and role scope, state transitions, policy, concurrency, audit, idempotency and payment verification on the server. Use shared validation and typed contracts. Keep pages thin and reuse existing patterns.
- Keep the prototype at zero incremental cost with open-source code, free-tier quotas and sandbox/test integrations. Check current provider terms and remaining quota before enabling a provider. Disable spend, automatic upgrades and live delivery. Maintain deterministic local alternatives with explicit mode labels and the same business and security invariants.
- Use synthetic borrower and agent demo traces only. Keep real contacts, precise personal locations, actual recordings, account details, production tokens and confidential documents out of fixtures, logs, screenshots, prompts, integrations and Git. Keep privileged credentials server-side. Keep `.env.example` placeholder-only.
- Extend the verified baseline incrementally. Phase 3 is documentation only. Database structures and APIs here are proposals until a later implementation phase is authorized.

## Security and integrity

- Scope each read, write, job, cache partition and event to organization and authorized membership. Use least privilege, RLS, field-level redaction and masked projections. Require explicit scope checks in privileged workers. Derive identity, organization and authoritative timestamps on the server.
- Validate compliance decisions before scheduling and again at execution. Record allowed and denied actions with policy version and reason. Escalate uncertainty for human review. Obtain documented lender approval for policy settings before live use.
- Accept payment only through authenticated provider evidence and transactional reconciliation. Never infer settlement from browser callbacks, an offline event, agent input or an unverified receipt. Prevent duplicates with provider IDs and database constraints. Track partial balances and reversals explicitly.
- Encrypt transport and sensitive storage, minimize private fields, enforce approved retention and capture conditions, protect browser caches, and use append-only tamper-evident audit records. Keep AI advisory and require human approval of hardship recommendations, material policy exceptions and learning changes.

## Feature definition of done

1. Link requirement IDs and acceptance cases. Record explicit assumptions and resolve any source conflict affecting expected behavior before deployment.
2. Implement the real flow through its normal entry point with authorized scope, errors and a meaningful success result. Provide loading, empty, denied, offline and retry states where applicable. Keep the mobile flow keyboard and screen-reader usable.
3. Exercise the happy path, negative authorization, cross-tenant boundary, validation, concurrent or duplicate requests, edge cases and recovery paths relevant to the feature. Include a regression test for each business invariant introduced. Use synthetic data and label external modes in test evidence.
4. Run `npm run build` and relevant test suites. Verify stored state, audit event and UI projection together for critical actions. For a migration, test a clean database and the supported upgrade path locally before any authorized remote rollout.
5. Update traceability, user-facing docs and progress with actual evidence and pending gaps. Review the Git diff for secrets, reference PDFs, unrelated churn and fabricated claims.
