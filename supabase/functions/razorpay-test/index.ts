import { razorpayHandler } from "../_shared/razorpay.mjs"

Deno.serve(razorpayHandler((name: string) => Deno.env.get(name)))
