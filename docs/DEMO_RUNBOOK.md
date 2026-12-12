# Recover-IQ synthetic demonstration

## Start the local workspace

Use Node.js 22.12+ or 24+, npm, Docker Desktop and supported Chrome. From the project directory run:

```sh
npm ci
npm run demo:start
npm run demo:seed
npm run dev
```

Use the URLs printed by Vite. Sign in with `cedar.l1@example.test`, or substitute `l2`, `agent`, `borrower` or `executive`. The local password is in the ignored `.env.demo.local` file. Separate browser profiles let several roles view the same case simultaneously. Use Lotus accounts to demonstrate organization isolation. For built preview, run `npm run build:local` and `npm run preview`. Reports and payment pages label the signed simulation.

## Walk through intake, recovery and settlement

1. As L1 open Case intake, choose Branch 1 / Portfolio 1 and upload a new CSV. Use unique uppercase synthetic account references, one borrower reference already linked to the demo portal (`P001`) and a second new borrower reference. Use columns `account_ref,borrower_ref,dpd,opening_due_minor,currency,source_version`. Set a high and low overdue value, INR, positive paise amounts and source version 1. Compare import results and the risk-ranked queue. Re-import the same version and confirm case identity remains stable.
2. Open the high-risk case, show contribution reasons and available agents. Imported CSV contains no trusted PIN or skills. Use a seeded field case such as the case associated with synthetic account `A001` to demonstrate scoped assignment. Compare work queues and show why missing or expired evidence receives neutral treatment. On an agent session prepare field capture, capture consented coarse location, and save a multilingual synthetic note. Disconnect and reconnect to show encrypted offline drafts and existing-session synchronization. On L2 open the same case, inspect the no-tiles map and confirm submitted evidence. The marker represents device-reported coarse location with separate human review.
3. Request an approved `demo-v1` reminder on a contact-eligible seeded case. Run `npm run demo:dispatch` in a separate terminal to process local simulation. Try an unknown revision, an active hold or a cap repeat to see the Firewall denial and audit reason. The borrower portal can record a planned repayment and a dispute. Resolve the dispute as a scoped manager. `npm run demo:escalate` evaluates promises already due without changing their deadlines.
4. In the borrower portal open the new `P001` case. Create a simulation intent for a partial amount. Use `npm run demo:payment -- INTENT_UUID` and inspect the lower balance and receipt. Repeat with an intent for the remainder and verify the paid state across two roles. Repeat the same signed callback via the regression tests to see duplicate protection. Review stored report metrics as Executive, then open Audit as L1 and verify the chain.
5. In Strategies run a comparison with a fixed seed. Change the digital response assumption and compare results. Show that the cohort, scenario costs and action counts are established from stored data and user assumptions. Record the run mode and assumptions alongside any screenshot.
6. For the optional local voice round-trip, use an existing model and synthetic or specifically licensed clips with the Phase 8 commands in [PROGRESS.md](PROGRESS.md#phase-8-recovery-rehearsal). Review the draft before submit. Use the typed multilingual field when local speech is unavailable or confidence is insufficient.

## Reproduce checks

```sh
npm run test:integration
npm run test:phase5
npm run test:phase6
npm run test:phase7
npm run test:phase8
npm run test:phase9
npm run typecheck
npm run build
npm run build:local
npm run test:browser:all
npx supabase db lint --local --schema public,riq_private --level warning
npm audit --omit=dev
```

Keep the local stack on loopback. The browser suite prefers the built local profile and installed Chrome. Phase 9 generates unique CSV references for each run and exercises the branch's typed note fallback even when a local speech service is absent. Provider callbacks, hosted smoke tests and physical-device checks have separate acceptance steps in [DEPLOYMENT.md](DEPLOYMENT.md) and [INTEGRATIONS.md](INTEGRATIONS.md).
