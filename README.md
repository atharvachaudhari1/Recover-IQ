# Recover-IQ

Recover-IQ is an AI-powered debt collection prototype for banks and NBFCs, started for Quasar 5.0. The workspace supports canonical intake, explainable recovery scoring, agent allocation, policy-gated outreach, encrypted field drafts, borrower requests, signed settlement, scoped reporting and a reproducible strategy simulator. See the [demo walkthrough](docs/DEMO_RUNBOOK.md) and [Phase 9 audit](docs/FINAL_REQUIREMENT_AUDIT.md).

The [Phase 11 implementation report](docs/PHASE_11_REPORT.md) lists the redesigned routes, local preview commands and verification evidence.

Reviewed updates to `phase-11/corporate-ui` go through the native GitHub–Vercel production workflow. Use a feature branch for implementation and target the production branch only after review. [Production deployment runbook](docs/DEPLOYMENT.md#phase-12a-github-production-deployments)

## Local development

Use Node.js 22.12+ in the 22.x series or Node.js 24+, with npm.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. The landing route works with no environment file or hosted account.

On **Sign in**, select Executive, L1 Manager, L2 Manager, Recovery Agent, or Borrower, or let Recover-IQ use your assigned role. **Create an account** accepts an administrator-issued invitation code so you can set a password for your invited email. [Account setup](docs/DEPLOYMENT.md#invite-based-account-setup)

On the deployment branch, `npm run dev:hosted` runs the browser app against the verified synthetic Supabase Cloud project using `.env.hosted.local`. The normal development profile uses the loopback Docker setup. [Hosted setup and verification](docs/DEPLOYMENT.md#phase-10a-cloud-database-gate)

## Build and preview

```sh
npm run build
npm run preview
```

The build type-checks the app and Vite config before writing the static site to `dist/`. The production preview serves the web app manifest and service worker. The worker precaches the app shell and local build assets. Deploy to an HTTPS origin with an `index.html` fallback for client-side routes.

The npm override in `package.json` selects the patched build-time Glob version for Workbox.

## Project structure

```text
public/                  PWA icons
src/
  components/            Reusable UI components
    ui/                  shadcn/ui component destination
  pages/                 Route-level views
  layouts/               Shared route layouts
  hooks/                 Reusable React hooks
  services/              API and Supabase integrations
  types/                 Shared TypeScript types
  utils/                 Shared utilities and shadcn class merging
  offline/               Dexie schema and offline behavior as needed
supabase/
  migrations/            Database migrations
  functions/             Edge Functions
```

## Integrations

- **UI** uses React, Vite, TypeScript, Tailwind CSS and React Router. Add shadcn/ui components with `npm exec -- shadcn add <component>`. The `@/` alias resolves to `src/`. [shadcn/ui Vite guide](https://ui.shadcn.com/docs/installation/vite)
- **Supabase** uses a shared, typed client and explicit local, hosted synthetic or external sandbox modes. Use `npm run demo:start` and `npm run demo:seed` for loopback, or follow the hosted setup for private configuration. [Deployment runbook](docs/DEPLOYMENT.md)
- **Field work** uses Leaflet for coarse visit markers, Dexie for encrypted drafts and Workbox for app-shell caching. Provider mode, test coverage and remaining external validation are documented separately. [Integrations](docs/INTEGRATIONS.md)
