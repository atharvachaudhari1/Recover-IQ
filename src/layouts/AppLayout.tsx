import { Outlet } from "react-router"

export function AppLayout() {
  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-12">
      <Outlet />
    </main>
  )
}
