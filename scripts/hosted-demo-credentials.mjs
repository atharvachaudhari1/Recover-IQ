import { existsSync } from "node:fs"
import { join } from "node:path"

export function hostedDemoCredentialsPath(project) {
  const prior = ".env.hosted-users." + project + ".local"
  if (existsSync(prior)) return prior
  return join("secrets", "hosted-users." + project + ".json")
}
