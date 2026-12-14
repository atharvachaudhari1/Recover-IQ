import { execFileSync, spawn } from "node:child_process"
import { createServer, request } from "node:http"
import { createConnection } from "node:net"
import { randomUUID } from "node:crypto"
import { mkdtempSync, rmdirSync } from "node:fs"
import { createRequire } from "node:module"
import { resolve, dirname, join } from "node:path"
import { tmpdir } from "node:os"

const project = process.argv.includes("--scratch")
  ? "recover-iq-phase5-scratch"
  : "recover-iq-phase4"
const require = createRequire(import.meta.url)
const cli = resolve(
  dirname(require.resolve("supabase/package.json")),
  "dist/supabase.js",
)
const endpoint = execFileSync(
  "docker",
  ["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"],
  {
    encoding: "utf8",
  },
).trim()
const socketPath = endpoint.startsWith("npipe://")
  ? endpoint.slice("npipe://".length)
  : endpoint.startsWith("unix://")
    ? endpoint.slice("unix://".length)
    : null
if (!socketPath) throw new Error("Use a local Docker socket for the demo.")

const portBindings = "com.supabase.cli.project=" + project
const bootstrapStarts = new Map()
const names = () =>
  execFileSync(
    "docker",
    ["ps", "--filter", "label=" + portBindings, "--format", "{{.Names}}"],
    {
      encoding: "utf8",
    },
  )
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
function verifyBindings() {
  const containers = names()
  if (
    !containers.includes("supabase_kong_" + project) ||
    !containers.includes("supabase_db_" + project)
  )
    throw new Error("The API and database containers must be running.")
  for (const name of containers) {
    const lines = execFileSync("docker", ["port", name], {
      encoding: "utf8",
    }).trim()
    if (
      lines &&
      lines.split(/\r?\n/).some((line) => !line.includes(" -> 127.0.0.1:"))
    )
      throw new Error("Wildcard published port on " + name)
  }
}
if (names().length) {
  verifyBindings()
  console.log("Recover-IQ already running with loopback port bindings.")
  process.exit(0)
}

// Docker Desktop's bridge default alone did not constrain forwarded host addresses.
// Apply an explicit HostIp to this project's container-create requests.
const server = createServer(async (incoming, response) => {
  let body
  const url = new URL(incoming.url, "http://localhost")
  const startTarget = url.pathname.match(
    /\/containers\/([a-f0-9]{64})\/start$/,
  )?.[1]
  if (incoming.method === "POST" && bootstrapStarts.has(startTarget)) {
    const code = await bootstrapStarts.get(startTarget)
    response.writeHead(code === 0 ? 204 : 500).end()
    return
  }
  const headers = { ...incoming.headers }
  if (
    incoming.method === "POST" &&
    url.pathname.endsWith("/containers/create")
  ) {
    try {
      const chunks = []
      for await (const chunk of incoming) chunks.push(chunk)
      const container = JSON.parse(Buffer.concat(chunks).toString("utf8"))
      if (container.Labels?.["com.supabase.cli.project"] !== project)
        throw new Error("Unexpected Docker project")
      for (const bindings of Object.values(
        container.HostConfig?.PortBindings ?? {},
      ))
        for (const binding of bindings) binding.HostIp = "127.0.0.1"
      body = JSON.stringify(container)
      delete headers["transfer-encoding"]
      headers["content-length"] = Buffer.byteLength(body)
    } catch {
      response.writeHead(400).end()
      return
    }
  }
  const upstream = request(
    { socketPath, method: incoming.method, path: incoming.url, headers },
    (result) => {
      response.writeHead(result.statusCode, result.headers)
      result.pipe(response)
    },
  )
  upstream.on("error", () => response.writeHead(502).end())
  if (body) upstream.end(body)
  else incoming.pipe(upstream)
})
// Fresh database setup uses the Docker attach stream for its bootstrap container.
const streams = new Set()
server.on("upgrade", (incoming, downstream, pending) => {
  const route = new URL(incoming.url, "http://localhost").pathname
  const target = route.match(/\/containers\/([a-z0-9_-]+)\/attach$/i)?.[1]
  let bootstrap = false
  try {
    const label =
      target &&
      execFileSync(
        "docker",
        [
          "inspect",
          "--type",
          "container",
          "--format",
          '{{index .Config.Labels "com.supabase.cli.project"}} {{.Config.Image}} {{.State.Status}}',
          target,
        ],
        { encoding: "utf8" },
      ).trim()
    const [owner, image, state] = label?.split(" ") ?? []
    if (owner !== project) return downstream.destroy()
    bootstrap = /\/(gotrue|realtime):v[0-9]/.test(image) && state === "created"
  } catch {
    return downstream.destroy()
  }
  const upstream = createConnection(socketPath)
  streams.add(downstream)
  downstream.on("close", () => {
    streams.delete(downstream)
    upstream.destroy()
  })
  upstream.on("error", () => downstream.destroy())
  let handshake = Buffer.alloc(0)
  function relayHandshake(chunk) {
    handshake = Buffer.concat([handshake, chunk])
    const end = handshake.indexOf("\r\n\r\n")
    if (end < 0) return
    upstream.off("data", relayHandshake)
    const bodyOffset = end + 4
    downstream.write(handshake.subarray(0, bodyOffset))
    if (
      bootstrap &&
      /^HTTP\/1\.1 101/.test(handshake.toString("latin1", 0, bodyOffset))
    ) {
      // In proxied Docker mode, CLI v3 waits on attach output before requesting
      // start. Start the project's one-shot Auth or Realtime bootstrap after attach opens.
      bootstrapStarts.set(
        target,
        new Promise((resolve) => {
          const init = spawn("docker", ["start", target], {
            stdio: "ignore",
            windowsHide: true,
          })
          init.on("error", () => resolve(1))
          init.on("exit", resolve)
        }),
      )
    }
    if (handshake.length > bodyOffset)
      downstream.write(handshake.subarray(bodyOffset))
    upstream.pipe(downstream)
  }
  upstream.on("data", relayHandshake)
  upstream.on("connect", () => {
    upstream.write(
      [
        incoming.method + " " + incoming.url + " HTTP/" + incoming.httpVersion,
        "Host: localhost",
        "Connection: Upgrade",
        "Upgrade: tcp",
        "Content-Length: 0",
        "",
        "",
      ].join("\r\n"),
    )
    if (pending.length) upstream.write(pending)
    downstream.pipe(upstream)
  })
})
// Keep the proxy available only while the checked-in Supabase CLI starts.
const onWindows = process.platform === "win32"
const temporaryDirectory = onWindows
  ? null
  : mkdtempSync(join(tmpdir(), "recover-iq-docker-"))
const bridge = onWindows
  ? "//./pipe/recover-iq-" + randomUUID()
  : join(temporaryDirectory, "docker.sock")
await new Promise((resolve, reject) => {
  server.once("error", reject)
  server.listen(bridge, resolve)
})
try {
  const command = spawn(process.execPath, [cli, "start"], {
    windowsHide: true,
    env: {
      ...process.env,
      DOCKER_CONTEXT: "",
      DOCKER_HOST: (onWindows ? "npipe://" : "unix://") + bridge,
    },
    stdio: ["ignore", "pipe", "pipe"],
  })
  command.stderr.on("data", (buffer) => {
    for (const line of buffer.toString().split(/\r?\n/))
      if (line && !/key|password|token|postgresql:\/\//i.test(line))
        console.error(line)
  })
  command.stdout.on("data", (buffer) => {
    for (const line of buffer.toString().split(/\r?\n/))
      if (
        /Error|Error:|failed/.test(line) &&
        !/key|password|token|postgresql:\/\//i.test(line)
      )
        console.error(line)
  })
  const code = await new Promise((resolve, reject) => {
    command.on("error", reject)
    command.on("exit", resolve)
  })
  if (code !== 0)
    throw new Error("Supabase local startup failed with exit code " + code)
  verifyBindings()
  console.log(
    "Recover-IQ started. Docker publishes API and database on IPv4 loopback.",
  )
} catch (error) {
  if (names().length)
    execFileSync(process.execPath, [cli, "stop", "--project-id", project], {
      stdio: "ignore",
    })
  throw error
} finally {
  for (const stream of streams) stream.destroy()
  server.closeAllConnections()
  server.close()
  if (temporaryDirectory) rmdirSync(temporaryDirectory)
}
