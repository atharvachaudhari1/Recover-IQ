import { workspaceClient, workspaceMode } from "./workspace"

export type TestCheckout = {
  mode: "razorpay_test"
  intent_id: string
  provider_id: string
  checkout_url: string | null
  amount_minor: number
  key_id: string
}
export type CheckoutKind = "order" | "link"

type CheckoutOptions = {
  key: string
  order_id: string
  amount: number
  currency: "INR"
  name: string
  handler: () => void
}
declare global {
  interface Window {
    Razorpay?: new (options: CheckoutOptions) => { open: () => void }
  }
}

export async function createTestCheckout(
  caseId: string,
  operation: string,
  amountMinor: number,
  kind: CheckoutKind,
) {
  if (workspaceMode() !== "external_sandbox")
    throw Error("Test checkout is disabled.")
  const client = workspaceClient()
  const { data, error } = await client.auth.getSession()
  if (error || !data.session) throw Error("Sign in to continue to checkout.")
  const response = await fetch(
    new URL(
      "/functions/v1/razorpay-test/checkout",
      import.meta.env.VITE_SUPABASE_URL,
    ),
    {
      method: "POST",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY!,
        Authorization: "Bearer " + data.session.access_token,
      },
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        case_id: caseId,
        operation_id: operation,
        amount_minor: amountMinor,
        kind,
      }),
    },
  )
  const row = await response.json()
  if (!response.ok)
    throw Error(
      String(row.error ?? row.outcome ?? "Checkout unavailable").replaceAll(
        "_",
        " ",
      ),
    )
  if (
    row.mode !== "razorpay_test" ||
    row.amount_minor !== amountMinor ||
    !/^rzp_test_[A-Za-z0-9]+$/.test(row.key_id) ||
    (kind === "link"
      ? !/^https:\/\/rzp\.io\/[A-Za-z0-9/_-]+$/.test(row.checkout_url ?? "") ||
        !/^plink_[A-Za-z0-9]+$/.test(row.provider_id)
      : !/^order_[A-Za-z0-9]+$/.test(row.provider_id))
  ) {
    throw Error("Unrecognized test checkout response.")
  }
  return row as TestCheckout
}

export async function openTestCheckout(
  checkout: TestCheckout,
  onComplete: () => void,
) {
  if (
    workspaceMode() !== "external_sandbox" ||
    !/^rzp_test_[A-Za-z0-9]+$/.test(checkout.key_id) ||
    !/^order_[A-Za-z0-9]+$/.test(checkout.provider_id)
  ) {
    throw Error("Unrecognized Razorpay Test Mode order.")
  }
  if (!window.Razorpay) {
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement("script")
      script.src = "https://checkout.razorpay.com/v1/checkout.js"
      script.referrerPolicy = "no-referrer"
      script.addEventListener("load", () => resolve(), { once: true })
      script.addEventListener(
        "error",
        () => {
          script.remove()
          reject(Error("Test checkout could not load."))
        },
        { once: true },
      )
      document.head.append(script)
    })
  }
  if (!window.Razorpay) throw Error("Test checkout could not load.")
  new window.Razorpay({
    key: checkout.key_id,
    order_id: checkout.provider_id,
    amount: checkout.amount_minor,
    currency: "INR",
    name: "Recover-IQ Test Mode",
    handler: onComplete,
  }).open()
}
