import { Link } from "react-router"
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  FileCheck2,
  Landmark,
  Lock,
  MapPin,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

const pipeline = [
  {
    step: "01",
    title: "Canonical Case Intake",
    detail:
      "Normalizes overdue loan accounts via CSV or API into exactly one shared case record—zero duplicates.",
  },
  {
    step: "02",
    title: "Explainable Risk & Lane Routing",
    detail:
      "Scores priority (0–100) from DPD, missed EMIs, and verified history; routes to Field or Digital Self-Cure.",
  },
  {
    step: "03",
    title: "Preventive Compliance Firewall",
    detail:
      "Blocks quiet-hour breaches, frequency-cap violations, and active dispute/hardship holds before dispatch.",
  },
  {
    step: "04",
    title: "Offline Field & Digital Execution",
    detail:
      "Equips agents with AES-GCM encrypted offline drafts and GPS check-ins while borrowers self-cure online.",
  },
  {
    step: "05",
    title: "Gateway-Verified Settlement & Audit",
    detail:
      "Marks cases paid only after signed confirmation and records every decision on a SHA-256 hash chain.",
  },
]

const pillars = [
  {
    icon: BarChart3,
    title: "Explainable Risk & Digital Twin",
    body: "Every priority score shows exact factor contributions and neutral missing-data treatment. Simulate digital-first vs field-first strategies on a frozen cohort before execution.",
  },
  {
    icon: ShieldCheck,
    title: "Compliance Firewall & Fair Care",
    body: "Server-side policy gates enforce quiet hours, cross-channel caps, and borrower consent. Multilingual hardship statements route to human review instead of punitive pressure.",
  },
  {
    icon: FileCheck2,
    title: "Tamper-Evident Audit & Settlement",
    body: "Idempotent payment reconciliation prevents duplicate postings or premature closures. Every operational and policy change appends to a verifiable hash-chained ledger.",
  },
]

const roles = [
  {
    role: "Executive",
    icon: Landmark,
    summary:
      "Portfolio recovery rates, INR collections, cost per recovered case, DPD ageing, and regional borrower sentiment.",
  },
  {
    role: "L1 Manager",
    icon: Sparkles,
    summary:
      "Canonical CSV intake, Digital Twin simulations, dual-control policy approvals, learning rollbacks, and audit verification.",
  },
  {
    role: "L2 Manager",
    icon: Users,
    summary:
      "Branch queue triage, smart agent allocation, GPS visit verification, dispute resolution, and hardship approvals.",
  },
  {
    role: "Recovery Agent",
    icon: MapPin,
    summary:
      "Mobile-first prioritized worklist, offline encrypted notes and call logs, consented coarse GPS check-ins, and personal progress.",
  },
  {
    role: "Borrower",
    icon: Smartphone,
    summary:
      "Clear loan balance visibility, secure payment links and verified receipts, promises-to-pay, disputes, and repayment support.",
  },
]

export function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-card">
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-lg bg-navy text-navy-foreground">
              <Landmark className="size-5" aria-hidden="true" />
            </span>
            <div className="leading-tight">
              <span className="text-base font-bold tracking-tight text-navy">
                Recover-IQ
              </span>
              <span className="hidden text-xs text-muted-foreground sm:block">
                Loan Recovery Management Platform
              </span>
            </div>
          </div>
          <nav
            aria-label="Public navigation"
            className="hidden items-center gap-6 text-sm font-medium text-muted-foreground md:flex"
          >
            <a href="#workflow" className="hover:text-foreground">
              Workflow
            </a>
            <a href="#pillars" className="hover:text-foreground">
              Capabilities
            </a>
            <a href="#roles" className="hover:text-foreground">
              Role Portals
            </a>
          </nav>
          <div className="flex items-center gap-3">
            <Button asChild className="bg-primary text-primary-foreground">
              <Link to="/sign-in">Sign in</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="border-b border-border bg-background py-12 sm:py-16">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-6">
              <Badge
                variant="outline"
                className="border-primary/25 bg-accent px-3 py-1 text-xs font-semibold text-primary"
              >
                Quasar 5.0 · FinTech PS01 · Banks &amp; NBFCs
              </Badge>
              <div className="space-y-3">
                <h1 className="text-3xl font-bold tracking-tight text-navy sm:text-4xl lg:text-5xl">
                  Recover-IQ
                </h1>
                <p className="text-lg font-medium text-foreground">
                  One Case. One Trail. Full Visibility.
                </p>
                <p className="max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                  An intelligent, compliance-first debt recovery platform that
                  turns overdue account data and field activity into ranked
                  priorities, policy-checked outreach, and gateway-verified
                  settlement across one canonical case record.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Button asChild size="lg" className="h-11 px-5">
                  <Link to="/sign-in">
                    Sign in to Workspace
                    <ArrowRight className="ml-2 size-4" aria-hidden="true" />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg" className="h-11">
                  <a href="#workflow">Explore Recovery Pipeline</a>
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="size-3.5 text-navy" aria-hidden="true" />
                  Row-Level Security &amp; Least Privilege
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2
                    className="size-3.5 text-emerald-700"
                    aria-hidden="true"
                  />
                  Offline-First Agent PWA
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck
                    className="size-3.5 text-primary"
                    aria-hidden="true"
                  />
                  SHA-256 Hash-Chained Audit
                </span>
              </div>
            </div>

            <Card
              id="workflow"
              className="border-border bg-card shadow-sm lg:col-span-6"
            >
              <CardHeader className="border-b border-border bg-navy px-5 py-4 text-navy-foreground">
                <CardTitle className="text-sm font-semibold tracking-wide uppercase">
                  End-to-End Canonical Case Lifecycle
                </CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-border p-0">
                {pipeline.map((item) => (
                  <div key={item.step} className="flex gap-3.5 px-5 py-3.5">
                    <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-accent font-mono text-xs font-bold text-primary">
                      {item.step}
                    </span>
                    <div>
                      <h2 className="text-sm font-semibold text-foreground">
                        {item.title}
                      </h2>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                        {item.detail}
                      </p>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </section>

        <section id="pillars" className="border-b border-border bg-card py-14">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-8 max-w-2xl">
              <h2 className="text-2xl font-bold tracking-tight text-navy">
                Built for Real Banking Operations
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Designed around accountability, borrower dignity, and
                reproducible policy enforcement from branch pilots to
                multi-portfolio scale.
              </p>
            </div>
            <div className="grid gap-6 md:grid-cols-3">
              {pillars.map((pillar) => {
                const Icon = pillar.icon
                return (
                  <Card key={pillar.title} className="border-border bg-card">
                    <CardHeader className="pb-2">
                      <div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-accent text-primary">
                        <Icon className="size-5" aria-hidden="true" />
                      </div>
                      <CardTitle className="text-base font-semibold text-foreground">
                        {pillar.title}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm leading-relaxed text-muted-foreground">
                        {pillar.body}
                      </p>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          </div>
        </section>

        <section id="roles" className="bg-background py-14">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-navy">
                  Five Role-Restricted Portals
                </h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  Every user signs into a dedicated workspace backed by
                  organization-scoped PostgreSQL RLS and masked projections.
                </p>
              </div>
              <Button asChild variant="outline">
                <Link to="/sign-in">Access Portal Sign-In</Link>
              </Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {roles.map((item) => {
                const Icon = item.icon
                return (
                  <Card key={item.role} className="border-border bg-card">
                    <CardContent className="p-4">
                      <div className="mb-2.5 flex items-center gap-2">
                        <Icon
                          className="size-4 text-primary"
                          aria-hidden="true"
                        />
                        <h3 className="text-sm font-semibold text-navy">
                          {item.role}
                        </h3>
                      </div>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {item.summary}
                      </p>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-card py-6">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-3 px-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:px-6">
          <div>
            <strong className="font-semibold text-navy">Recover-IQ</strong> ·
            GPTwinners · Quasar 5.0 FinTech PS01 Prototype
          </div>
          <div>
            Synthetic demonstration environment only · Zero live borrower PII ·
            Simulated delivery &amp; test settlement modes clearly labeled
          </div>
        </div>
      </footer>
    </div>
  )
}
