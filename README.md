# Recover-IQ

Recover-IQ is an AI-powered debt collection platform for banks and NBFCs, started for Quasar 5.0. The local workspace supports canonical intake, explainable recovery scoring, agent allocation, policy-gated simulated outreach, encrypted field drafts, borrower requests, signed local settlement, scoped reporting and a reproducible strategy simulator. See the [local demo and verification commands](docs/PROGRESS.md#phase-8-recovery-rehearsal).

## Local development

Use Node.js 22.12+ in the 22.x series or Node.js 24+, with npm.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. The landing route works with no environment file or hosted account.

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
- **Supabase** uses a shared, typed client from `getSupabaseClient()` in `src/services/supabase.ts`. Copy `.env.example` to `.env.local`, fill in the project URL and publishable key, and restart Vite. The client validates configuration on first use, and the landing route can still start independently. Keep privileged keys in server-side environments. [Supabase JavaScript client setup](https://supabase.com/docs/reference/javascript/initializing)
- **Charts, icons, maps and offline data** can use the installed Recharts, Lucide React, Leaflet and Dexie packages. The Vite PWA plugin handles app-shell caching. Map tile providers and database schemas can be selected when those features are implemented.
