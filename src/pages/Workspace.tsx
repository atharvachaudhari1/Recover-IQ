import { useCallback, useEffect, useState, type FormEvent } from "react"
import {
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useParams,
} from "react-router"
import {
  ArrowLeft,
  CalendarClock,
  CreditCard,
  Eye,
  EyeOff,
  FileWarning,
  HeartHandshake,
  History,
  Landmark,
  MapPin,
  MessageSquare,
} from "lucide-react"
import { Load, errorText, type Membership } from "@/components/Load"
import { RefChip } from "@/components/common/RefChip"
import { EmptyState, RestrictedState } from "@/components/common/StateFeedback"
import {
  CaseStatusBadge,
  ModeBadge,
  StatusPill,
} from "@/components/data/StatusBadge"
import { AppShell } from "@/components/layout/AppShell"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useCaseRevision } from "@/hooks/useCaseRevision"
import {
  cachedAgent,
  forgetField,
  replayField,
  setCachedAgent,
} from "@/offline/fieldDrafts"
import { workspaceClient, workspaceMode } from "@/services/workspace"
import {
  buildReadableRefs,
  formatDateTime,
  formatINR,
  formatLabel,
} from "@/utils/format"
import {
  BorrowerRequests,
  FieldCapture,
  FieldHistory,
  ReviewQueue,
  SyncWorkspace,
} from "./Delivery"
import { Intake } from "./Intake"
import {
  Learning,
  MoodReview,
  RegionalMood,
  Strategies,
  Support,
  SupportReview,
} from "./Intelligence"
import { BranchAssignments, BranchFieldVerification } from "./ManagerFieldViews"
import { Portfolios } from "./Portfolios"
import { Audit, CaseRecovery, Policies, RankedQueue } from "./Recovery"
import { CostCapture, Operations, PaymentSection, Receipt } from "./Settlement"

function Login() {
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setBusy(true)
    setError("")
    try {
      const { error } = await workspaceClient().auth.signInWithPassword({
        email: String(form.get("email")),
        password: String(form.get("password")),
      })
      if (error) throw error
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-navy hover:underline"
          >
            <span className="flex size-8 items-center justify-center rounded-md bg-navy text-white">
              <Landmark className="size-4" aria-hidden="true" />
            </span>
            <span>Recover-IQ</span>
          </Link>
          <ModeBadge mode={workspaceMode()} />
        </div>

        <Card className="border-border bg-card shadow-sm">
          <CardHeader className="space-y-1 pb-4">
            <h1 className="text-2xl font-bold tracking-tight text-navy">
              Sign in
            </h1>
            <CardDescription className="text-sm">
              Enter your provisioned Recover-IQ staff or borrower credentials.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={submit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="login-email">Email</Label>
                <Input
                  id="login-email"
                  required
                  type="email"
                  name="email"
                  autoComplete="username"
                  placeholder="name@organization.example"
                  className="h-11"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="login-password">Password</Label>
                <div className="relative">
                  <Input
                    id="login-password"
                    required
                    type={showPassword ? "text" : "password"}
                    name="password"
                    autoComplete="current-password"
                    className="h-11 pr-10"
                  />
                  <button
                    type="button"
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" aria-hidden="true" />
                    ) : (
                      <Eye className="size-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                disabled={busy}
                className="h-11 w-full text-sm font-semibold"
              >
                {busy ? "Signing in…" : "Sign in"}
              </Button>

              {error && (
                <p
                  role="alert"
                  className="rounded-md border border-destructive/30 bg-red-50 p-3 text-xs font-medium text-destructive"
                >
                  {error}
                </p>
              )}
            </form>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-muted-foreground">
          Public registration is disabled. Demo identities are restricted to
          synthetic organization scopes.
        </p>
      </div>
    </main>
  )
}

const caseSections = [
  ["all", "All sections"],
  ["risk", "Risk & history"],
  ["operations", "Allocation & firewall"],
  ["field", "Field & mood"],
  ["financial", "Payments, promises & costs"],
] as const

function Cases({
  member,
  view,
  showOverview = false,
}: {
  member: Membership
  view?: "promise" | "dispute" | "notes" | "visit" | "payment" | "support"
  showOverview?: boolean
}) {
  const { caseId } = useParams()
  const { search } = useLocation()
  const [staffTab, setStaffTab] = useState(() =>
    member.role === "l2" && new URLSearchParams(search).get("section") === "operations"
      ? "operations"
      : "all",
  )

  const revision = useCaseRevision(caseId)
  const fetchDirectory = useCallback(async () => {
    let query = workspaceClient()
      .from("case_directory")
      .select("*")
      .eq("org_id", member.org_id)
      .order("created_at", { ascending: false })
    if (caseId) query = query.eq("id", caseId)
    const { data, error } = await query
    if (error) throw error
    return data
  }, [caseId, member.org_id])

  if (!caseId && member.role !== "borrower") {
    return <RankedQueue member={member} showOverview={showOverview} />
  }

  return (
    <Load
      key={caseId || "list"}
      revision={revision}
      fetchData={fetchDirectory}
      retainOnRefresh
    >
      {(rows) => {
        if (!rows.length) {
          return (
            <EmptyState
              title={caseId ? "Case unavailable" : "No cases"}
              description={
                caseId
                  ? "Case unavailable for this account."
                  : "No authorized cases."
              }
              action={
                caseId && (
                  <Button asChild variant="outline" size="sm">
                    <Link to={`/${member.role}/cases`}>Back to cases</Link>
                  </Button>
                )
              }
            />
          )
        }

        // Borrower Account List View
        if (!caseId) {
          const refs = buildReadableRefs(
            rows.flatMap((row) => (row.id ? [row.id] : [])),
          )
          return (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-navy">
                  My Loan Accounts
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  Review your current balance, download verified receipts, or
                  request repayment support.
                </p>
              </div>
              <h2 className="text-lg font-semibold text-navy">Cases</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {rows.map((row) => (
                  <Card
                    key={row.id}
                    className="border-border bg-card shadow-xs"
                  >
                    <CardContent className="space-y-4 p-5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <Link
                          to={`/borrower/cases/${row.id}`}
                          data-case-id={row.id}
                          className="hover:underline"
                        >
                          <RefChip
                            id={row.id!}
                            label={refs.get(row.id!)}
                            showCopy={false}
                          />
                        </Link>
                        <CaseStatusBadge status={row.status ?? "open"} />
                      </div>

                      <div className="grid grid-cols-1 gap-2 rounded-lg border border-border bg-secondary/40 p-3 text-left min-[360px]:grid-cols-3 min-[360px]:text-center">
                        <div>
                          <p className="text-[11px] text-muted-foreground">
                            Opening
                          </p>
                          <p className="text-xs font-semibold text-foreground tabular-nums">
                            {formatINR(row.opening_due_minor)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-muted-foreground">
                            Verified Paid
                          </p>
                          <p className="text-xs font-semibold text-emerald-700 tabular-nums">
                            {formatINR(row.confirmed_net_minor)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-muted-foreground">
                            Remaining
                          </p>
                          <p className="text-sm font-bold text-navy tabular-nums">
                            {formatINR(row.due_minor)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span>
                          {row.dpd}{" "}
                          {row.status === "paid"
                            ? "DPD at last intake"
                            : "days overdue"}
                        </span>
                        <Button asChild size="sm">
                          <Link to={`/borrower/cases/${row.id}`}>
                            {row.status === "paid" ? "View details" : "View & Pay"}
                          </Link>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )
        }

        const current = rows[0]
        const base = `/${member.role}/cases/${caseId}`
        const isStaff = member.role !== "borrower"

        // Canonical Case Header (shared on main view and focused sub-routes)
        const headerCard = (
          <Card className="border-border bg-card shadow-xs">
            <CardContent className="space-y-4 p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {view ? (
                      <Button asChild variant="outline" size="sm">
                        <Link to={base}>
                          <ArrowLeft
                            className="mr-1 size-3.5"
                            aria-hidden="true"
                          />
                          Back to case
                        </Link>
                      </Button>
                    ) : (
                      <Button
                        asChild
                        variant="ghost"
                        size="sm"
                        className="-ml-2"
                      >
                        <Link to={`/${member.role}/cases`}>
                          <ArrowLeft
                            className="mr-1 size-3.5"
                            aria-hidden="true"
                          />
                          All cases
                        </Link>
                      </Button>
                    )}
                    <RefChip id={current.id!} prefix="CASE" />
                    <CaseStatusBadge status={current.status ?? "open"} />
                  </div>
                  <h1 className="text-xl font-bold tracking-tight text-navy">
                    Case details
                  </h1>
                  <p className="text-xs text-muted-foreground">
                    {current.status === "paid"
                      ? `Paid · ${current.dpd} DPD at last intake`
                      : `${current.dpd} days overdue`}{" "}
                    · Source version {current.source_version}
                  </p>
                </div>

                <dl className="grid w-full grid-cols-1 gap-3 rounded-lg border border-border bg-secondary/40 px-4 py-3 min-[360px]:grid-cols-3 sm:w-auto">
                  <div>
                    <dt className="text-[11px] text-muted-foreground">
                      Opening Due
                    </dt>
                    <dd className="text-sm font-semibold text-foreground tabular-nums">
                      {formatINR(current.opening_due_minor)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-muted-foreground">
                      {workspaceMode() === "external_sandbox"
                        ? "Verified Test"
                        : "Verified Paid"}
                    </dt>
                    <dd className="text-sm font-semibold text-emerald-700 tabular-nums">
                      {formatINR(current.confirmed_net_minor)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-muted-foreground">
                      Remaining Due
                    </dt>
                    <dd className="text-sm font-bold text-navy tabular-nums">
                      {formatINR(current.due_minor)}
                    </dd>
                  </div>
                </dl>
              </div>
            </CardContent>
          </Card>
        )

        // Focused Mobile-First Sub-Routes (/pay, /promises, /disputes, /support, /visit, /notes)
        if (view) {
          return (
            <div className="space-y-5">
              {headerCard}
              {view === "payment" &&
                ["agent", "l1", "l2", "borrower"].includes(member.role) && (
                  <PaymentSection
                    member={member}
                    caseId={caseId}
                    due={current.due_minor ?? 0}
                    mode="payment"
                  />
                )}
              {(view === "visit" || view === "notes") &&
                member.role === "agent" && (
                  <FieldCapture
                    key={view}
                    member={member}
                    caseId={caseId}
                    dpd={current.dpd ?? 0}
                    initial={view === "visit" ? "visit" : "note"}
                  />
                )}
              {(view === "promise" || view === "dispute") &&
                ["agent", "l1", "l2", "borrower"].includes(member.role) && (
                  <BorrowerRequests
                    member={member}
                    caseId={caseId}
                    mode={view}
                  />
                )}
              {view === "support" &&
                ["agent", "l1", "l2", "borrower"].includes(member.role) && (
                  <Support
                    key={caseId + "support"}
                    member={member}
                    caseId={caseId}
                    form={true}
                  />
                )}
            </div>
          )
        }

        const quickActions = (
          <>
            {member.role === "borrower" && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Button
                  asChild
                  variant="default"
                  className="h-auto flex-col gap-1.5 py-3"
                >
                  <Link to={base + "/pay"}>
                    <CreditCard className="size-4" aria-hidden="true" />
                    <span className="text-xs">
                      {(current.due_minor ?? 0) > 0 ? "Make Payment" : "Receipts"}
                    </span>
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  className="h-auto flex-col gap-1.5 py-3"
                >
                  <Link to={base + "/promises"}>
                    <CalendarClock className="size-4" aria-hidden="true" />
                    <span className="text-xs">Repayment Promise</span>
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  className="h-auto flex-col gap-1.5 py-3"
                >
                  <Link to={base + "/disputes"}>
                    <FileWarning className="size-4" aria-hidden="true" />
                    <span className="text-xs">Submit Dispute</span>
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  className="h-auto flex-col gap-1.5 py-3"
                >
                  <Link to={base + "/support"}>
                    <HeartHandshake className="size-4" aria-hidden="true" />
                    <span className="text-xs">Repayment Support</span>
                  </Link>
                </Button>
              </div>
            )}

            {member.role === "agent" && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Button
                  asChild
                  variant="default"
                  className="h-auto flex-col gap-1.5 py-3"
                >
                  <Link to={`/agent/cases/${caseId}/visit`}>
                    <MapPin className="size-4" aria-hidden="true" />
                    <span className="text-xs">Visit check-in</span>
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  className="h-auto flex-col gap-1.5 py-3"
                >
                  <Link to={`/agent/cases/${caseId}/notes`}>
                    <MessageSquare className="size-4" aria-hidden="true" />
                    <span className="text-xs">Call and note capture</span>
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  className="h-auto flex-col gap-1.5 py-3"
                >
                  <Link to={base + "/pay"}>
                    <CreditCard className="size-4" aria-hidden="true" />
                    <span className="text-xs">Collect Payment</span>
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  className="h-auto flex-col gap-1.5 py-3"
                >
                  <Link to={base + "/promises"}>
                    <CalendarClock className="size-4" aria-hidden="true" />
                    <span className="text-xs">Log Promise</span>
                  </Link>
                </Button>
              </div>
            )}
          </>
        )

        const detailPanels = (
          <div className="min-w-0 space-y-6">
            {isStaff &&
              (staffTab === "all" ||
                staffTab === "risk" ||
                staffTab === "operations") && (
                <CaseRecovery
                  member={member}
                  caseId={caseId}
                  scopeRevision={revision}
                  section={
                    staffTab === "risk"
                      ? "risk"
                      : staffTab === "operations"
                        ? "operations"
                        : "all"
                  }
                />
              )}

            {(staffTab === "all" || staffTab === "field") &&
              ["agent", "l1", "l2"].includes(member.role) && (
                <div className="space-y-6">
                  <FieldHistory
                    caseId={caseId}
                    canReview={member.role === "l1" || member.role === "l2"}
                  />
                  {(member.role === "l1" || member.role === "l2") && (
                    <MoodReview caseId={caseId} />
                  )}
                </div>
              )}

            {(staffTab === "all" || staffTab === "financial") && (
              <div className="space-y-6">
                {["agent", "l1", "l2", "borrower"].includes(member.role) && (
                  <PaymentSection
                    member={member}
                    caseId={caseId}
                    due={current.due_minor ?? 0}
                  />
                )}
                {["l1", "l2"].includes(member.role) && (
                  <CostCapture caseId={caseId} />
                )}
                {["agent", "l1", "l2", "borrower"].includes(member.role) && (
                  <div className="grid gap-6 lg:grid-cols-2">
                    <BorrowerRequests member={member} caseId={caseId} />
                    <Support
                      key={caseId + "support"}
                      member={member}
                      caseId={caseId}
                      form={false}
                    />
                  </div>
                )}
              </div>
            )}

            {(staffTab === "all" || staffTab === "risk") && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base font-semibold">
                    <History
                      className="size-4 text-primary"
                      aria-hidden="true"
                    />
                    <span>Case history</span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <Load
                    fetchData={async () => {
                      const { data, error } = await workspaceClient()
                        .from("case_history")
                        .select("id,event_type,created_at,source_version")
                        .eq("case_id", caseId)
                        .eq("org_id", member.org_id)
                        .order("created_at")
                      if (error) throw error
                      return data
                    }}
                  >
                    {(items) =>
                      items.length ? (
                        <ol className="space-y-2 border-l-2 border-border pl-4">
                          {items.map((i) => (
                            <li key={i.id} className="relative text-sm">
                              <span
                                className="absolute top-1.5 -left-[21px] size-2.5 rounded-full border-2 border-primary bg-card"
                                aria-hidden="true"
                              />
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-medium text-foreground">
                                  {formatLabel(i.event_type)} · source version{" "}
                                  {i.source_version}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  {formatDateTime(i.created_at)}
                                </span>
                              </div>
                            </li>
                          ))}
                        </ol>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          No history yet.
                        </p>
                      )
                    }
                  </Load>
                </CardContent>
              </Card>
            )}
          </div>
        )

        const tabs = caseSections.filter(
          ([key]) =>
            member.role !== "executive" || key === "all" || key === "risk",
        )

        return (
          <div className="space-y-6">
            {headerCard}
            {quickActions}
            {isStaff ? (
              <Tabs
                value={staffTab}
                onValueChange={setStaffTab}
                className="min-w-0 gap-4"
              >
                <TabsList
                  aria-label="Case detail sections"
                  className="h-auto! w-full flex-wrap justify-start gap-1 p-1"
                >
                  {tabs.map(([key, title]) => (
                    <TabsTrigger
                      key={key}
                      value={key}
                      className="min-h-9 flex-none px-3"
                    >
                      {member.role === "agent" && key === "operations"
                        ? "Compliance firewall"
                        : title}
                    </TabsTrigger>
                  ))}
                </TabsList>
                <TabsContent value={staffTab} className="min-w-0">
                  {detailPanels}
                </TabsContent>
              </Tabs>
            ) : (
              detailPanels
            )}
          </div>
        )
      }}
    </Load>
  )
}

function ReceiptRoute({ role }: { role: string }) {
  const { receiptId } = useParams()
  return receiptId ? <Receipt receiptId={receiptId} role={role} /> : null
}

function Authorized({
  members,
  online,
}: {
  members: Membership[]
  online: boolean
}) {
  const [selected, select] = useState(
    () => sessionStorage.getItem("riq-member") ?? "",
  )
  const [error, setError] = useState("")
  const member = members.find((m) => m.id === selected) ?? members[0]
  const location = useLocation()

  useEffect(() => {
    const prior = cachedAgent()
    if (prior && (prior.id !== member?.id || member.role !== "agent"))
      void forgetField(prior).catch(() => {})
    if (member?.role !== "agent") return
    const sync = () => void replayField(member).catch(() => {})
    setCachedAgent(member)
    sync()
    window.addEventListener("online", sync)
    window.addEventListener("focus", sync)
    const interval = window.setInterval(sync, 15000)
    return () => {
      window.removeEventListener("online", sync)
      window.removeEventListener("focus", sync)
      window.clearInterval(interval)
    }
  }, [member])

  async function logout() {
    try {
      if (member?.role === "agent") await forgetField(member)
      const { error } = await workspaceClient().auth.signOut({ scope: "local" })
      if (error) throw error
    } catch (e) {
      setError(errorText(e))
    }
  }

  if (!member) {
    return (
      <div className="min-h-screen bg-background p-6">
        <RestrictedState
          title="Access unavailable"
          message="No active membership is attached to this account."
          action={
            <Button type="button" onClick={logout}>
              Sign out
            </Button>
          }
        />
        {error && <p role="alert">{error}</p>}
      </div>
    )
  }

  const base = "/" + member.role
  if (location.pathname === "/sign-in") return <Navigate replace to={base} />

  return (
    <AppShell
      member={member}
      members={members}
      online={online}
      onSelectMember={(id) => {
        sessionStorage.setItem("riq-member", id)
        select(id)
      }}
      onLogout={logout}
    >
      {error && (
        <p role="alert" className="mb-4 text-sm font-medium text-destructive">
          {error}
        </p>
      )}
      <Routes key={member.id}>
        <Route
          path={base}
          element={
            <Cases
              member={member}
              showOverview={["executive", "l1", "l2"].includes(member.role)}
            />
          }
        />
        <Route path={base + "/cases"} element={<Cases member={member} />} />
        <Route
          path={base + "/cases/:caseId"}
          element={<Cases member={member} />}
        />

        {member.role === "executive" && (
          <Route
            path="/executive/portfolios"
            element={<Portfolios member={member} />}
          />
        )}

        {["agent", "l1", "l2", "borrower"].includes(member.role) && (
          <>
            <Route
              path={base + "/cases/:caseId/promises"}
              element={<Cases member={member} view="promise" />}
            />
            <Route
              path={base + "/cases/:caseId/disputes"}
              element={<Cases member={member} view="dispute" />}
            />
            <Route
              path={base + "/cases/:caseId/pay"}
              element={<Cases member={member} view="payment" />}
            />
            <Route
              path={base + "/receipts/:receiptId"}
              element={<ReceiptRoute role={member.role} />}
            />
            <Route
              path={base + "/cases/:caseId/support"}
              element={<Cases member={member} view="support" />}
            />
          </>
        )}

        {(member.role === "l1" || member.role === "l2") && (
          <Route
            path={base + "/reviews"}
            element={<ReviewQueue member={member} />}
          />
        )}

        {member.role === "l2" && (
          <>
            <Route
              path="/l2/assignments"
              element={<BranchAssignments member={member} />}
            />
            <Route
              path="/l2/field"
              element={<BranchFieldVerification member={member} />}
            />
          </>
        )}

        {member.role === "agent" && (
          <>
            <Route
              path="/agent/progress"
              element={<Operations member={member} />}
            />
            <Route
              path="/agent/sync"
              element={<SyncWorkspace member={member} />}
            />
            <Route
              path="/agent/cases/:caseId/notes"
              element={<Cases member={member} view="notes" />}
            />
            <Route
              path="/agent/cases/:caseId/visit"
              element={<Cases member={member} view="visit" />}
            />
          </>
        )}

        {["executive", "l1", "l2"].includes(member.role) && (
          <Route
            path={base + "/reports"}
            element={<Operations member={member} />}
          />
        )}

        {member.role === "l1" && (
          <>
            <Route path="/l1/intake" element={<Intake member={member} />} />
            <Route path="/l1/policies" element={<Policies member={member} />} />
            <Route path="/l1/audit" element={<Audit member={member} />} />
            <Route
              path="/l1/strategies"
              element={<Strategies member={member} />}
            />
            <Route path="/l1/learning" element={<Learning member={member} />} />
          </>
        )}

        {["executive", "l1", "l2"].includes(member.role) && (
          <Route
            path={base + "/sentiment"}
            element={<RegionalMood member={member} />}
          />
        )}

        {["l1", "l2"].includes(member.role) && (
          <Route
            path={base + "/support"}
            element={<SupportReview member={member} />}
          />
        )}

        <Route
          path="*"
          element={
            <RestrictedState
              title="Page unavailable"
              message="Page unavailable for this membership."
              action={
                <Button asChild variant="outline">
                  <Link to={base}>Open cases</Link>
                </Button>
              }
            />
          }
        />
      </Routes>
    </AppShell>
  )
}

export function Workspace() {
  const [subject, setSubject] = useState<string | null | undefined>(undefined)
  const [error, setError] = useState("")
  const [online, setOnline] = useState(() => navigator.onLine)
  const location = useLocation()

  useEffect(() => {
    const changed = () => setOnline(navigator.onLine)
    window.addEventListener("online", changed)
    window.addEventListener("offline", changed)
    return () => {
      window.removeEventListener("online", changed)
      window.removeEventListener("offline", changed)
    }
  }, [])

  useEffect(() => {
    try {
      const { data } = workspaceClient().auth.onAuthStateChange(
        (event, session) => {
          if (event === "SIGNED_OUT")
            void forgetField(cachedAgent()).catch(() => {})
          setSubject(session?.user.id ?? null)
        },
      )
      return () => data.subscription.unsubscribe()
    } catch (e) {
      setError(errorText(e))
    }
  }, [])

  const offlineAgent = !online && cachedAgent()
  if (offlineAgent && /^\/agent(?:\/|$)/.test(location.pathname)) {
    return (
      <div className="min-h-screen bg-background">
        <header className="border-b border-border bg-card px-4 py-3">
          <div className="mx-auto flex max-w-4xl items-center justify-between">
            <Link to="/" className="font-bold text-navy hover:underline">
              Recover-IQ
            </Link>
            <StatusPill tone="warning">Offline Field Workspace</StatusPill>
          </div>
        </header>
        <main className="mx-auto max-w-4xl p-4 sm:p-6">
          <SyncWorkspace member={offlineAgent} />
        </main>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-background p-6">
        <RestrictedState title="Workspace unavailable" message={error} />
      </div>
    )
  }

  if (subject === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <p role="status" className="text-sm font-medium text-muted-foreground">
          Restoring session…
        </p>
      </div>
    )
  }

  if (!subject) {
    return location.pathname === "/sign-in" ? (
      <Login />
    ) : (
      <Navigate replace to="/sign-in" />
    )
  }

  return (
    <Load
      key={subject + location.pathname}
      fetchData={async () => {
        const { data, error } = await workspaceClient()
          .from("memberships")
          .select("id,org_id,role,organizations!memberships_org_id_fkey(name)")
          .eq("user_id", subject)
          .eq("active", true)
          .order("id")
        if (error) throw error
        return data.map((row) => ({
          id: row.id,
          org_id: row.org_id,
          role: row.role,
          org_name: row.organizations?.name,
        }))
      }}
    >
      {(members) => <Authorized members={members} online={online} />}
    </Load>
  )
}
