import { deliveryHandler } from "../_shared/delivery.mjs"

Deno.serve(deliveryHandler((name: string) => Deno.env.get(name)))
