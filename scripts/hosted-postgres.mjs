import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"

export function hostedPostgres(project) {
  if (!/^[a-z0-9]{20}$/.test(project ?? ""))
    throw Error("Use a Supabase project ref.")
  const host = process.env.RIQ_DB_HOST
  const ca = process.env.RIQ_DB_CA_FILE
  const password = process.env.RIQ_DB_PASSWORD
  const direct = host === "db." + project + ".supabase.co"
  if (
    (!direct && !/^[a-z0-9-]+\.pooler\.supabase\.com$/.test(host ?? "")) ||
    !password ||
    /[\r\n]/.test(password) ||
    !ca ||
    !existsSync(ca)
  )
    throw Error(
      "Provide the project hostname, CA and PostgreSQL password privately.",
    )
  const args = [
    "-XwqAt",
    "-h",
    host,
    "-p",
    "5432",
    "-d",
    "postgres",
    "-U",
    direct ? "postgres" : "postgres." + project,
    "-v",
    "ON_ERROR_STOP=1",
    "-v",
    "VERBOSITY=terse",
  ]
  const docker = process.env.RIQ_PG_CLIENT === "docker"
  if (docker) {
    const endpoint = execFileSync(
      "docker",
      ["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      },
    ).trim()
    if (!/^(?:npipe:\/\/|unix:\/\/)/.test(endpoint))
      throw Error(
        "The PostgreSQL client fallback requires a local Docker engine.",
      )
  }
  const cert = docker ? readFileSync(ca).toString("base64") : ""
  const command = docker ? "docker" : "psql"
  const dockerArgs = [
    "exec",
    "-i",
    "supabase_db_recover-iq-phase4",
    "sh",
    "-c",
    [
      "IFS= read -r PGPASSWORD && IFS= read -r ca || exit 3",
      "umask 077",
      "PGSSLROOTCERT=$(mktemp) || exit 3",
      "trap 'rm -f \"$PGSSLROOTCERT\"' EXIT",
      'printf %s "$ca" | base64 -d > "$PGSSLROOTCERT" || exit 3',
      "export PGSSLMODE=verify-full PGSSLROOTCERT PGCONNECT_TIMEOUT=15 PGPASSWORD",
      'psql "$@"',
    ].join("\n"),
    "hosted-postgres",
    ...args,
  ]
  const env = docker
    ? {
        PATH: process.env.PATH,
        SystemRoot: process.env.SystemRoot,
        USERPROFILE: process.env.USERPROFILE,
        HOME: process.env.HOME,
        DOCKER_CONFIG: process.env.DOCKER_CONFIG,
        DOCKER_CONTEXT: process.env.DOCKER_CONTEXT,
        DOCKER_HOST: process.env.DOCKER_HOST,
      }
    : {
        PATH: process.env.PATH,
        SystemRoot: process.env.SystemRoot,
        PGPASSWORD: password,
        PGSSLMODE: "verify-full",
        PGSSLROOTCERT: ca,
        PGCONNECT_TIMEOUT: "15",
      }
  return (sql) => {
    try {
      return execFileSync(command, docker ? dockerArgs : args, {
        input: docker ? password + "\n" + cert + "\n" + sql : sql,
        encoding: "utf8",
        env,
        timeout: 35000,
        stdio: ["pipe", "pipe", "pipe"],
      }).trim()
    } catch (error) {
      const category =
        error.code === "ENOENT"
          ? "client unavailable"
          : error.code === "ETIMEDOUT"
            ? "client timed out"
            : /could not translate|no such host/i.test(error.stderr ?? "")
              ? "pooler DNS unavailable"
              : /permission denied/i.test(error.stderr ?? "")
                ? "permission denied"
                : /password authentication failed/i.test(error.stderr ?? "")
                  ? "authentication failed"
                  : /certificate verify failed/i.test(error.stderr ?? "")
                    ? "certificate verification failed"
                    : "query or transport error"
      throw Error("Hosted PostgreSQL operation failed (" + category + ").")
    }
  }
}
