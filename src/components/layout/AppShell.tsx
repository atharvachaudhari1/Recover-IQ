import { useState, type ReactNode } from "react"
import { Link, useLocation } from "react-router"
import {
  Activity,
  BarChart3,
  Briefcase,
  Building2,
  ClipboardCheck,
  FileSpreadsheet,
  GitBranch,
  HeartHandshake,
  Landmark,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  MessageSquareHeart,
  RefreshCw,
  Scale,
  ShieldCheck,
  Sliders,
  UserCheck,
  Wifi,
  WifiOff,
  type LucideIcon,
} from "lucide-react"
import { cn } from "cn"
import type { Membership } from "@/components/Load"
import { ModeBadge } from "@/components/data/StatusBadge"
import { OfflineBanner } from "@/components/common/StateFeedback"
import { Button } from "@/components/ui/button"
import { NativeSelect } from "@/components/ui/native-select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { workspaceMode } from "@/services/workspace"

export const ROLE_LABELS: Record<string, string> = {
  executive: "Executive",
  l1: "L1 Manager",
  l2: "L2 Manager",
  agent: "Recovery Agent",
  borrower: "Borrower",
}

type NavItem = {
  label: string
  to: string
  icon: LucideIcon
  group: string
  exact?: boolean
}

function navItemsForRole(role: string): NavItem[] {
  const base = "/" + role
  if (role === "executive") {
    return [
      {
        label: "Overview",
        to: "/executive",
        icon: LayoutDashboard,
        group: "Executive",
        exact: true,
      },
      {
        label: "Cases",
        to: "/executive/cases",
        icon: Briefcase,
        group: "Executive",
      },
      {
        label: "Portfolios",
        to: "/executive/portfolios",
        icon: Building2,
        group: "Executive",
      },
      {
        label: "Reports",
        to: "/executive/reports",
        icon: BarChart3,
        group: "Analytics",
      },
      {
        label: "Regional mood",
        to: "/executive/sentiment",
        icon: MessageSquareHeart,
        group: "Analytics",
      },
    ]
  }
  if (role === "l1") {
    return [
      {
        label: "Overview",
        to: "/l1",
        icon: LayoutDashboard,
        group: "Operations",
        exact: true,
      },
      {
        label: "Cases",
        to: "/l1/cases",
        icon: Briefcase,
        group: "Operations",
      },
      {
        label: "Case intake",
        to: "/l1/intake",
        icon: FileSpreadsheet,
        group: "Operations",
      },
      {
        label: "Review queue",
        to: "/l1/reviews",
        icon: ClipboardCheck,
        group: "Operations",
      },
      {
        label: "Support reviews",
        to: "/l1/support",
        icon: HeartHandshake,
        group: "Operations",
      },
      {
        label: "Strategies",
        to: "/l1/strategies",
        icon: GitBranch,
        group: "Governance & AI",
      },
      {
        label: "Policies",
        to: "/l1/policies",
        icon: Scale,
        group: "Governance & AI",
      },
      {
        label: "Policy learning",
        to: "/l1/learning",
        icon: Sliders,
        group: "Governance & AI",
      },
      {
        label: "Audit",
        to: "/l1/audit",
        icon: ShieldCheck,
        group: "Governance & AI",
      },
      {
        label: "Reports",
        to: "/l1/reports",
        icon: BarChart3,
        group: "Analytics",
      },
      {
        label: "Regional mood",
        to: "/l1/sentiment",
        icon: MessageSquareHeart,
        group: "Analytics",
      },
    ]
  }
  if (role === "l2") {
    return [
      {
        label: "Overview",
        to: "/l2",
        icon: LayoutDashboard,
        group: "Branch Operations",
        exact: true,
      },
      {
        label: "Cases",
        to: "/l2/cases",
        icon: Briefcase,
        group: "Branch Operations",
      },
      {
        label: "Assignments",
        to: "/l2/assignments",
        icon: UserCheck,
        group: "Branch Operations",
      },
      {
        label: "Field verification",
        to: "/l2/field",
        icon: MapPin,
        group: "Branch Operations",
      },
      {
        label: "Review queue",
        to: "/l2/reviews",
        icon: ClipboardCheck,
        group: "Reviews",
      },
      {
        label: "Support reviews",
        to: "/l2/support",
        icon: HeartHandshake,
        group: "Reviews",
      },
      {
        label: "Reports",
        to: "/l2/reports",
        icon: BarChart3,
        group: "Analytics",
      },
      {
        label: "Regional mood",
        to: "/l2/sentiment",
        icon: MessageSquareHeart,
        group: "Analytics",
      },
    ]
  }
  if (role === "agent") {
    return [
      {
        label: "Cases",
        to: "/agent/cases",
        icon: Briefcase,
        group: "Field Work",
      },
      {
        label: "Field sync",
        to: "/agent/sync",
        icon: RefreshCw,
        group: "Field Work",
      },
      {
        label: "Field progress",
        to: "/agent/progress",
        icon: Activity,
        group: "Field Work",
      },
    ]
  }
  return [
    {
      label: "Cases",
      to: base + "/cases",
      icon: Briefcase,
      group: "My Loans",
    },
  ]
}

function isNavActive(pathname: string, item: NavItem, role: string): boolean {
  if (item.exact) {
    return pathname === item.to
  }
  if (item.label === "Cases" && pathname === `/${role}`) {
    return role === "agent" || role === "borrower"
  }
  return pathname === item.to || pathname.startsWith(item.to + "/")
}

export function AppShell({
  member,
  members,
  onSelectMember,
  onLogout,
  online,
  children,
}: {
  member: Membership
  members: Membership[]
  onSelectMember: (id: string) => void
  onLogout: () => void
  online: boolean
  children: ReactNode
}) {
  const location = useLocation()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const items = navItemsForRole(member.role)
  const groups = [...new Set(items.map((item) => item.group))]
  const mode = workspaceMode()
  const mobileBottom = member.role === "agent" || member.role === "borrower"

  const navContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center gap-2.5 border-b border-border bg-navy px-4 text-navy-foreground">
        <span className="flex size-8 items-center justify-center rounded-md bg-white/10">
          <Landmark className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 leading-tight">
          <Link
            to="/"
            onClick={() => setDrawerOpen(false)}
            className="block truncate text-sm font-bold tracking-tight text-white hover:underline"
          >
            Recover-IQ
          </Link>
          <span className="block truncate text-[11px] text-slate-300">
            {member.org_name ?? "Authorized Organization"}
          </span>
        </div>
      </div>

      <nav
        aria-label="Workspace navigation"
        className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
      >
        {groups.map((group) => (
          <div key={group}>
            <p className="mb-1.5 px-2.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              {group}
            </p>
            <ul className="space-y-1">
              {items
                .filter((i) => i.group === group)
                .map((item) => {
                  const Icon = item.icon
                  const active = isNavActive(
                    location.pathname,
                    item,
                    member.role,
                  )
                  return (
                    <li key={item.to}>
                      <Link
                        to={item.to}
                        onClick={() => setDrawerOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
                          active
                            ? "bg-accent font-semibold text-primary"
                            : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                        )}
                      >
                        <Icon className="size-4 shrink-0" aria-hidden="true" />
                        <span>{item.label}</span>
                      </Link>
                    </li>
                  )
                })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-border p-3 text-xs text-muted-foreground">
        <div className="flex items-center justify-between gap-2">
          <span>Role: {ROLE_LABELS[member.role] ?? member.role}</span>
          <span
            className={cn(
              "inline-flex items-center gap-1 font-medium",
              online ? "text-emerald-700" : "text-amber-700",
            )}
          >
            {online ? (
              <Wifi className="size-3.5" aria-hidden="true" />
            ) : (
              <WifiOff className="size-3.5" aria-hidden="true" />
            )}
            {online ? "Online" : "Offline"}
          </span>
        </div>
      </div>
    </div>
  )

  return (
    <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
      <div className="min-h-screen bg-background text-foreground">
        <a
          href="#workspace-main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-navy focus:px-3 focus:py-2 focus:text-sm focus:text-white"
        >
          Skip to main content
        </a>

        <div className="flex min-h-screen">
          <aside className="no-print hidden w-64 shrink-0 border-r border-border bg-sidebar lg:block">
            <div className="sticky top-0 h-screen">{navContent}</div>
          </aside>

          <SheetContent
            side="left"
            className="w-72 max-w-[calc(100vw-2rem)] p-0 [&>[data-slot=sheet-close]]:text-white [&>[data-slot=sheet-close]]:hover:bg-white/10"
          >
            <SheetHeader className="sr-only">
              <SheetTitle>Workspace Navigation</SheetTitle>
              <SheetDescription>
                Pages available to your active membership.
              </SheetDescription>
            </SheetHeader>
            {navContent}
          </SheetContent>

          <div className="flex min-w-0 flex-1 flex-col">
            <header className="no-print sticky top-0 z-20 border-b border-border bg-card">
              <OfflineBanner online={online} />
              <div className="flex min-h-16 flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6">
                <div className="flex min-w-0 items-center gap-2.5">
                  <SheetTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="lg:hidden"
                      aria-label="Open navigation menu"
                    >
                      <Menu className="size-4" />
                    </Button>
                  </SheetTrigger>
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <Link
                      to="/"
                      className="text-sm font-bold text-navy hover:underline lg:hidden"
                    >
                      Recover-IQ
                    </Link>
                    <span className="inline-flex items-center rounded-md bg-navy px-2 py-0.5 text-xs font-semibold text-white">
                      {ROLE_LABELS[member.role] ?? member.role}
                    </span>
                    {member.org_name && (
                      <span className="hidden text-xs font-medium text-muted-foreground sm:inline">
                        {member.org_name}
                      </span>
                    )}
                    <div className="hidden md:block">
                      <ModeBadge mode={mode} />
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  {members.length > 1 && (
                    <div className="w-44 sm:w-52">
                      <label className="sr-only" htmlFor="membership-switcher">
                        Membership
                      </label>
                      <NativeSelect
                        id="membership-switcher"
                        aria-label="Membership"
                        value={member.id}
                        onChange={(e) => onSelectMember(e.target.value)}
                        className="h-9 text-xs"
                      >
                        {members.map((m) => (
                          <option key={m.id} value={m.id}>
                            {ROLE_LABELS[m.role] ?? m.role} ·{" "}
                            {m.org_name ?? m.org_id.slice(0, 8)}
                          </option>
                        ))}
                      </NativeSelect>
                    </div>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onLogout}
                    className="h-9 gap-1.5"
                  >
                    <LogOut className="size-3.5" aria-hidden="true" />
                    <span>Sign out</span>
                  </Button>
                </div>
              </div>
            </header>

            <main
              id="workspace-main"
              tabIndex={-1}
              className={cn(
                "mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6",
                mobileBottom && "pb-24 lg:pb-8",
              )}
            >
              {children}
            </main>
          </div>
        </div>

        {mobileBottom && items.length > 0 && (
          <nav
            aria-label="Mobile quick navigation"
            className="no-print fixed right-0 bottom-0 left-0 z-30 border-t border-border bg-card px-2 py-1.5 shadow-md lg:hidden"
          >
            <div className="mx-auto flex max-w-md items-center justify-around gap-1">
              {items.map((item) => {
                const Icon = item.icon
                const active = isNavActive(location.pathname, item, member.role)
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-md px-2 py-1 text-[11px] font-medium transition-colors",
                      active
                        ? "bg-accent font-semibold text-primary"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <Icon className="size-4" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                )
              })}
            </div>
          </nav>
        )}
      </div>
    </Sheet>
  )
}
