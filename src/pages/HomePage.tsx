import { Link } from "react-router"

export function HomePage() {
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">Recover-IQ</h1>
      <Link className="mt-5 inline-block underline" to="/sign-in">
        Sign in
      </Link>
    </>
  )
}
