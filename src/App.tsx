import { Route, Routes } from "react-router"
import { AppLayout } from "@/layouts/AppLayout"
import { HomePage } from "@/pages/HomePage"
import { lazy, Suspense } from "react"

const Workspace = lazy(() =>
  import("@/pages/Workspace").then((module) => ({ default: module.Workspace })),
)

export function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<HomePage />} />
      </Route>
      <Route
        path="*"
        element={
          <Suspense fallback={<main>Loading workspace…</main>}>
            <Workspace />
          </Suspense>
        }
      />
    </Routes>
  )
}
