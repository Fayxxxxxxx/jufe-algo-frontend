#!/usr/bin/env node
// =============================================================================
// packages/userscript/scripts/simulate.mjs — 插件全链路模拟验证（W3d-07）
//
// 不进生产打包：本脚本只用 esbuild 把 scripts/sim-entry.ts 打成临时 ESM，
// 然后在一个本地 fake plugin server（真实 HTTP）上跑：
//   claim → token → start → page → status
// 并额外覆盖：分页 digest 独立复核（I-166）、断点续传/重放、restart（I-167）、
// 401 / 426 / 429 / 409 SYNC_RESTART_EXCEEDED / 422 digest 不匹配、QOJ mock 页面。
//
// 运行：node packages/userscript/scripts/simulate.mjs
// 退出码：0 = 全部通过；1 = 有失败（失败项逐条打印）。
//
// 说明：后端 B3 的 /api/plugin/sync-sessions 尚未合并；本脚本按 public.yaml 契约
// 实现 fake server，等价于 W3d-07 的 mock 版本；对真后端复跑是未决项（交回 Lead）。
// =============================================================================
import { execFileSync } from "node:child_process"
import { createHash, randomUUID } from "node:crypto"
import { mkdirSync } from "node:fs"
import { createServer } from "node:http"
import { dirname, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const packageRoot = resolve(here, "..")
const repoRoot = resolve(packageRoot, "../..")
const esbuildBin = resolve(repoRoot, "node_modules/esbuild/bin/esbuild")
// 生成物放 node_modules/.cache（已被 git/eslint/prettier 忽略，且本机可写）。
const outDir = resolve(repoRoot, "node_modules/.cache/jufe-algo-userscript-sim")
const bundlePath = resolve(outDir, "userscript-sim.mjs")

function buildBundle() {
  mkdirSync(outDir, { recursive: true })
  execFileSync(
    process.execPath,
    [
      esbuildBin,
      resolve(here, "sim-entry.ts"),
      "--bundle",
      "--format=esm",
      "--platform=node",
      "--target=es2022",
      "--charset=utf8",
      "--legal-comments=none",
      "--log-level=warning",
      "--outfile=" + bundlePath,
    ],
    { stdio: "inherit" },
  )
}

/* ------------------------------- 断言与输出 ------------------------------- */
let passed = 0
const failures = []
function check(condition, label, extra) {
  if (condition) {
    passed += 1
    console.log("  PASS  " + label)
  } else {
    failures.push(label + (extra ? " :: " + extra : ""))
    console.log("  FAIL  " + label + (extra ? " :: " + extra : ""))
  }
}

function section(title) {
  console.log("")
  console.log("== " + title + " ==")
}

function sleep(ms) {
  return new Promise((resolvePromise) => setTimeout(resolvePromise, ms))
}

async function waitFor(predicate, timeoutMs = 5000, intervalMs = 20) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    if (await predicate()) return true
    await sleep(intervalMs)
  }
  return false
}

/* ------------------------------ I-166 digest ------------------------------ */
// 独立实现（不复用被测代码），用于验证客户端与服务端逐字节一致。
function canonicalDigest(records) {
  const canonical = records
    .map(
      (record) =>
        record.external_submit_id +
        "\u001f" +
        record.problem_key +
        "\u001f" +
        record.verdict +
        "\u001f" +
        String(Date.parse(record.submitted_at)),
    )
    .join("\u001e")
  return createHash("sha256").update(canonical, "utf8").digest("hex")
}

function base64UrlSha256(value) {
  return createHash("sha256").update(value, "utf8").digest("base64url")
}

/* -------------------------------- fake server ------------------------------ */
function sendJson(res, status, body, headers = {}) {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(payload),
    ...headers,
  })
  res.end(payload)
}

function sendProblem(res, status, code, detail, extraHeaders = {}) {
  const payload = JSON.stringify({
    type: "about:blank",
    title: code,
    status,
    detail,
    code,
    trace_id: "sim-trace-" + status,
  })
  res.writeHead(status, {
    "Content-Type": "application/problem+json",
    "Content-Length": Buffer.byteLength(payload),
    ...extraHeaders,
  })
  res.end(payload)
}

async function readJson(req) {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const text = Buffer.concat(chunks).toString("utf8")
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

function createFakePluginServer() {
  const state = {
    auth: { challenge: null, claimCode: null, claimed: false, pluginCode: null, consumed: false },
    deviceToken: "sim-device-token-" + randomUUID(),
    sessions: new Map(),
    flags: {
      minProtocol: 1,
      revokeToken: false,
      restartOnPage: null,
      restartDone: false,
      restartExceededPage: null,
      rateLimitStart: false,
    },
    seen: {
      protocolVersions: new Set(),
      startTokens: new Set(),
      sessionTokens: new Set(),
      submittedPages: [],
      digests: [],
    },
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1")
    const path = url.pathname

    // 模拟脚本专用的“授权页”端点：登记 PKCE challenge 并发放 claim_code。
    if (path === "/__sim/authorizations" && req.method === "POST") {
      const body = await readJson(req)
      state.auth.challenge = body && typeof body.challenge === "string" ? body.challenge : null
      state.auth.claimed = false
      state.auth.consumed = false
      state.auth.pluginCode = null
      state.auth.claimCode = "claimcode" + randomUUID().replace(/-/g, "")
      sendJson(res, 201, { claim_code: state.auth.claimCode })
      return
    }

    if (!path.startsWith("/api/plugin/")) {
      sendProblem(res, 404, "NOT_FOUND", "no such endpoint")
      return
    }

    const protocolHeader = req.headers["x-plugin-protocol-version"]
    state.seen.protocolVersions.add(String(protocolHeader ?? ""))
    if (Number(protocolHeader) < state.flags.minProtocol) {
      sendProblem(res, 426, "UPGRADE_REQUIRED", "插件协议版本过旧，请升级插件。")
      return
    }

    // ---- POST /api/plugin/claims ----
    if (path === "/api/plugin/claims" && req.method === "POST") {
      const body = await readJson(req)
      if (!body || body.claim_code !== state.auth.claimCode) {
        sendProblem(res, 400, "INVALID_ARGUMENT", "领取码无效。")
        return
      }
      if (state.auth.claimed) {
        sendProblem(res, 409, "ALREADY_EXISTS", "领取码已被使用。")
        return
      }
      state.auth.claimed = true
      state.auth.pluginCode = "plugin-code-" + randomUUID().replace(/-/g, "")
      sendJson(res, 200, {
        plugin_code: state.auth.pluginCode,
        challenge_method: "S256",
        expires_at: new Date(Date.now() + 2 * 60 * 1000).toISOString(),
      })
      return
    }

    // ---- POST /api/plugin/tokens ----
    if (path === "/api/plugin/tokens" && req.method === "POST") {
      const body = await readJson(req)
      if (!body || !state.auth.pluginCode || state.auth.consumed) {
        sendProblem(res, 401, "UNAUTHENTICATED", "一次性 code 无效或已被使用。")
        return
      }
      const verifierOk =
        typeof body.code_verifier === "string" &&
        base64UrlSha256(body.code_verifier) === state.auth.challenge
      if (body.code !== state.auth.pluginCode || !verifierOk) {
        sendProblem(res, 422, "INVALID_PKCE", "PKCE 校验失败，请重新发起授权。")
        return
      }
      state.auth.consumed = true
      sendJson(res, 200, {
        token: state.deviceToken,
        expires_at: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
        scope: "oj.sync",
        risk_version: "2026-12-04-v1",
      })
      return
    }

    // ---- POST /api/plugin/sync-sessions ----
    if (path === "/api/plugin/sync-sessions" && req.method === "POST") {
      const token = req.headers["x-plugin-token"]
      state.seen.startTokens.add(String(token ?? ""))
      if (state.flags.revokeToken || token !== state.deviceToken) {
        sendProblem(res, 401, "UNAUTHENTICATED", "插件凭据无效或已撤销，请回网页重新授权。")
        return
      }
      if (state.flags.rateLimitStart) {
        state.flags.rateLimitStart = false
        sendProblem(res, 429, "RATE_LIMITED", "请求过于频繁，请稍后再试。", { "Retry-After": "3" })
        return
      }
      const body = await readJson(req)
      if (
        !body ||
        !Number.isInteger(body.per_page) ||
        !Number.isInteger(body.remote_count) ||
        typeof body.request_id !== "string"
      ) {
        sendProblem(res, 400, "INVALID_ARGUMENT", "同步会话参数不合法。")
        return
      }
      const existing = state.sessions.get(body.request_id)
      if (existing) {
        sendJson(res, 200, sessionPayload(existing))
        return
      }
      const totalPages = body.remote_count === 0 ? 0 : Math.ceil(body.remote_count / body.per_page)
      const session = {
        id: randomUUID(),
        token: "sim-session-token-" + randomUUID().replace(/-/g, ""),
        platform: body.platform,
        perPage: body.per_page,
        remoteCount: body.remote_count,
        totalPages,
        expectedPage: 1,
        pagesReceived: 0,
        recordsReceived: 0,
        completed: false,
        status: "ACTIVE",
        parts: new Map(),
      }
      state.sessions.set(body.request_id, session)
      sendJson(res, 201, sessionPayload(session), {
        Location: "/api/plugin/sync-sessions/" + session.id,
      })
      return
    }

    // ---- POST /api/plugin/sync-sessions/{id}/pages ----
    const pageMatch = /^\/api\/plugin\/sync-sessions\/([^/]+)\/pages$/.exec(path)
    if (pageMatch && req.method === "POST") {
      const sessionToken = req.headers["x-plugin-session-token"]
      state.seen.sessionTokens.add(String(sessionToken ?? ""))
      const session = [...state.sessions.values()].find((item) => item.id === pageMatch[1])
      if (!session || session.token !== sessionToken) {
        sendProblem(res, 401, "UNAUTHENTICATED", "同步会话不存在或已过期，请重新发起同步。")
        return
      }
      const body = await readJson(req)
      if (!body || !Array.isArray(body.records) || typeof body.has_next !== "boolean") {
        sendProblem(res, 400, "INVALID_ARGUMENT", "分页请求不合法。")
        return
      }
      state.seen.submittedPages.push(body.page)
      state.seen.digests.push(body.digest)
      if (state.flags.restartExceededPage === body.page) {
        sendProblem(
          res,
          409,
          "SYNC_RESTART_EXCEEDED",
          "同步重启次数已达上限（最多 3 次），请稍后再试。",
        )
        return
      }
      if (state.flags.restartOnPage === body.page && !state.flags.restartDone) {
        state.flags.restartDone = true
        session.expectedPage = 1
        session.pagesReceived = 0
        session.recordsReceived = 0
        session.parts.clear()
        sendJson(res, 200, {
          page: body.page,
          accepted: 0,
          duplicated: false,
          completed: false,
          next_expected_page: 1,
          checkpoint: null,
        })
        return
      }
      if (body.records.length > session.perPage) {
        sendProblem(res, 422, "INVALID_ARGUMENT", "单页记录数超过会话上限。")
        return
      }
      if (body.digest !== canonicalDigest(body.records)) {
        sendProblem(res, 422, "DIGEST_MISMATCH", "分页摘要与内容不一致。")
        return
      }
      const duplicate = session.parts.has(body.page)
      if (!duplicate) {
        if (body.page !== session.expectedPage) {
          sendProblem(res, 409, "SYNC_PAGE_ORDER", "页码顺序不正确。")
          return
        }
        const isLast = body.page >= session.totalPages
        if (isLast && body.has_next) {
          sendProblem(res, 422, "REMOTE_COUNT_MISMATCH", "远端记录数与 has_next 不一致。")
          return
        }
        session.parts.set(body.page, body.records.length)
        session.pagesReceived += 1
        session.recordsReceived += body.records.length
        session.expectedPage = body.page + 1
        if (isLast) {
          session.completed = true
          session.status = "DONE"
        }
      }
      sendJson(res, 200, {
        page: body.page,
        accepted: duplicate ? 0 : body.records.length,
        duplicated: duplicate,
        completed: session.completed,
        next_expected_page: session.expectedPage,
        checkpoint: null,
      })
      return
    }

    // ---- GET /api/plugin/sync-sessions/{id} ----
    const statusMatch = /^\/api\/plugin\/sync-sessions\/([^/]+)$/.exec(path)
    if (statusMatch && req.method === "GET") {
      const sessionToken = req.headers["x-plugin-session-token"]
      const session = [...state.sessions.values()].find((item) => item.id === statusMatch[1])
      if (!session || session.token !== sessionToken) {
        sendProblem(res, 404, "NOT_FOUND", "同步会话不存在或已过期。")
        return
      }
      sendJson(res, 200, {
        session_id: session.id,
        platform: session.platform,
        status: session.status,
        pages_received: session.pagesReceived,
        records_received: session.recordsReceived,
        expected_page: session.expectedPage,
        completed: session.completed,
        checkpoint: null,
        expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
        last_error: null,
      })
      return
    }

    sendProblem(res, 404, "NOT_FOUND", "no such plugin endpoint")
  })

  function sessionPayload(session) {
    return {
      session_id: session.id,
      session_token: session.token,
      expected_page: session.expectedPage,
      page_delay_seconds: 0,
      expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      limits: {
        max_pages: session.platform === "LUOGU" ? 500 : 200,
        max_records: session.platform === "LUOGU" ? 10000 : 20000,
        per_page: session.perPage,
      },
    }
  }

  return {
    state,
    async listen() {
      await new Promise((resolvePromise) => server.listen(0, "127.0.0.1", resolvePromise))
      const address = server.address()
      return "http://127.0.0.1:" + address.port
    },
    close() {
      return new Promise((resolvePromise) => server.close(resolvePromise))
    },
  }
}

/* ---------------------------------- mock OJ -------------------------------- */
const LUOGU_UID = "123456"

function luoguRecords(count) {
  return Array.from({ length: count }, (_, index) => ({
    id: 90000 + index,
    submitTime: 1765000000 + index * 60,
    status: index % 4 === 0 ? 12 : index % 4 === 1 ? 6 : 5,
    language: 34,
    problem: { pid: "P" + (3000 + index), title: "Problem " + (3000 + index) },
    user: { uid: Number(LUOGU_UID) },
  }))
}

function luoguContextHtml({ uid, perPage, count, rows }) {
  const context = {
    currentUser: { uid: Number(uid) },
    currentData: { records: { result: rows, perPage, count } },
  }
  const encoded = encodeURIComponent(JSON.stringify(context))
  return (
    '<html><head><meta charset="utf-8"><title>记录</title></head><body><script>window._feInjection = JSON.parse(decodeURIComponent("' +
    encoded +
    '"));</script></body></html>'
  )
}

function makeLuoguFetcher(records, perPage) {
  let requests = 0
  const fetcher = async (url) => {
    requests += 1
    const parsed = new URL(url)
    if (parsed.origin !== "https://www.luogu.com.cn") {
      return { url, status: 500, text: "" }
    }
    if (parsed.pathname === "/") {
      return {
        url,
        status: 200,
        text: luoguContextHtml({ uid: LUOGU_UID, perPage, count: records.length, rows: [] }),
      }
    }
    if (parsed.pathname === "/record/list") {
      const page = Number(parsed.searchParams.get("page") ?? "1")
      const start = (page - 1) * perPage
      const rows = records.slice(start, start + perPage)
      return {
        url,
        status: 200,
        text: luoguContextHtml({ uid: LUOGU_UID, perPage, count: records.length, rows }),
      }
    }
    return { url, status: 404, text: "" }
  }
  fetcher.requests = () => requests
  return fetcher
}

function qojRows(startId, verdicts) {
  return verdicts.map((verdict, index) => {
    const id = String(startId + index)
    const problemId = String(700 + index)
    return {
      id,
      problemId,
      verdict,
      language: "C++17",
      time: "2026-12-08 23:0" + index + ":00",
    }
  })
}

function qojHtml({ username, page, rows, hasNext }) {
  const header =
    '<div><a href="/user/profile/' +
    username +
    '">' +
    username +
    '</a> <a href="/logout">Logout</a></div>'
  const body = rows
    .map(
      (row) =>
        "<tr>" +
        '<td><a href="/submission/' +
        row.id +
        '">#' +
        row.id +
        "</a></td>" +
        '<td><a href="/problem/' +
        row.problemId +
        '">Problem ' +
        row.problemId +
        "</a></td>" +
        '<td><a href="/user/profile/' +
        username +
        '">' +
        username +
        "</a></td>" +
        "<td>" +
        row.verdict +
        "</td>" +
        "<td>100</td>" +
        "<td>256 MB</td>" +
        "<td>" +
        row.language +
        "</td>" +
        "<td>&nbsp;</td>" +
        "<td>" +
        row.time +
        "</td>" +
        "</tr>",
    )
    .join("")
  const next = hasNext
    ? '<a href="/submissions?page=' + (page + 1) + "&amp;submitter=" + username + '">Next</a>'
    : ""
  return (
    "<html><body>" + header + "<table><tbody>" + body + "</tbody></table>" + next + "</body></html>"
  )
}

function makeQojFetcher() {
  const pageOne = qojRows(5000, ["Accepted", "Wrong Answer", "Time Limit Exceeded"])
  const pageTwo = qojRows(5003, ["Accepted", "Memory Limit Exceeded"])
  const fetcher = async (url) => {
    const parsed = new URL(url)
    if (parsed.origin !== "https://qoj.ac" || parsed.pathname !== "/submissions") {
      return { url, status: 404, text: "" }
    }
    const page = Number(parsed.searchParams.get("page") ?? "1")
    if (page === 1)
      return {
        url,
        status: 200,
        text: qojHtml({ username: "alice", page: 1, rows: pageOne, hasNext: true }),
      }
    if (page === 2)
      return {
        url,
        status: 200,
        text: qojHtml({ username: "alice", page: 2, rows: pageTwo, hasNext: false }),
      }
    return {
      url,
      status: 200,
      text: qojHtml({ username: "alice", page, rows: [], hasNext: false }),
    }
  }
  return fetcher
}

/* ---------------------------------- 主流程 --------------------------------- */
async function main() {
  buildBundle()
  const mod = await import(pathToFileURL(bundlePath).href + "?t=" + Date.now())
  const fake = createFakePluginServer()
  const baseUrl = await fake.listen()
  const { state } = fake
  console.log("[sim] fake plugin server: " + baseUrl)

  const store = mod.createMemoryStore()
  const tokens = mod.createTokenStore(store, baseUrl)
  const client = mod.createPluginClient({
    baseUrl,
    clientVersion: "0.3.0-sim",
    fetchImpl: (url, init) => fetch(url, init),
  })

  try {
    /* ---------------------------- 1) 授权链路 ---------------------------- */
    section("auth: claim -> token (I-172 verifier/claim via postMessage)")
    const pair = await mod.createPkcePair()
    check(/^[A-Za-z0-9_-]{43}$/.test(pair.verifier), "page PKCE verifier is 43-char base64url")
    const registered = await fetch(baseUrl + "/__sim/authorizations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ challenge: pair.challenge }),
    }).then((response) => response.json())
    check(
      typeof registered.claim_code === "string" && registered.claim_code.length >= 16,
      "claim_code issued by page",
    )

    let openedUrl = ""
    const flow = mod.createAuthorizationFlow({
      apiOrigin: baseUrl,
      client,
      tokens,
      clientVersion: "0.3.0-sim",
      locationOrigin: () => "https://www.luogu.com.cn",
      openPopup: (url) => {
        openedUrl = url
      },
    })
    await flow.begin("LUOGU")
    check(
      openedUrl.startsWith(baseUrl + "/plugin/authorize"),
      "authorize URL opens /plugin/authorize",
    )
    check(
      new URL(openedUrl).searchParams.get("origin") === "https://www.luogu.com.cn",
      "authorize URL carries opener origin (luogu)",
    )

    const rejectedOrigin = flow.acceptMessage({
      origin: "https://evil.example",
      data: {
        type: mod.AUTHORIZE_MESSAGE_PKCE,
        platform: "LUOGU",
        code_verifier: pair.verifier,
      },
    })
    check(
      rejectedOrigin.accept === false && rejectedOrigin.reason === "origin_mismatch",
      "message from foreign origin rejected",
    )

    const rejectedClaim = flow.acceptMessage({
      origin: baseUrl,
      data: { type: mod.AUTHORIZE_MESSAGE_CLAIM, platform: "LUOGU", claim_code: "short" },
    })
    check(
      rejectedClaim.accept === false && rejectedClaim.reason === "invalid_payload",
      "malformed claim message rejected",
    )

    const pkceVerdict = flow.acceptMessage({
      origin: baseUrl,
      data: { type: mod.AUTHORIZE_MESSAGE_PKCE, platform: "LUOGU", code_verifier: pair.verifier },
    })
    check(pkceVerdict.accept === true && pkceVerdict.kind === "pkce", "page verifier accepted")
    const claimVerdict = flow.acceptMessage({
      origin: baseUrl,
      data: {
        type: mod.AUTHORIZE_MESSAGE_CLAIM,
        platform: "LUOGU",
        claim_code: registered.claim_code,
      },
    })
    check(claimVerdict.accept === true && claimVerdict.kind === "claim", "page claim_code accepted")

    const connected = await waitFor(() => flow.snapshot().phase === "connected", 5000)
    check(connected, "authorization flow reaches connected (claim -> token)")
    const stored = tokens.load("LUOGU")
    check(
      stored !== null && stored.token === state.deviceToken,
      "device token exchanged and stored in GM memory store",
    )
    check(
      typeof state.auth.challenge === "string" &&
        base64UrlSha256(pair.verifier) === state.auth.challenge,
      "server re-computed PKCE challenge from page verifier",
    )

    /* ------------------------- 2) digest 逐字节一致 ------------------------ */
    section("digest: I-166 byte-for-byte (client vs independent implementation)")
    const digestRecords = [
      {
        external_submit_id: "1",
        problem_key: "P1",
        verdict: "AC",
        submitted_at: "2026-12-08T15:00:00.000Z",
      },
      {
        external_submit_id: "2",
        problem_key: "P2",
        verdict: "WRONG_ANSWER",
        submitted_at: "2026-12-08T15:01:30.500Z",
      },
    ]
    const clientDigest = await mod.computePageDigest(digestRecords)
    check(
      clientDigest === canonicalDigest(digestRecords),
      "client digest equals independent SHA-256 canonicalization",
    )
    check(/^[0-9a-f]{64}$/.test(clientDigest), "digest is 64-char lowercase hex")

    /* ------------------------- 3) 正常同步 5 条 / 2 页 --------------------- */
    section("sync: start -> page -> status (Luogu mock page, 5 records / per_page 3)")
    const token = stored.token
    const luoguFetcher = makeLuoguFetcher(luoguRecords(5), 3)
    const source = mod.createOjPageSource({
      platform: "LUOGU",
      account: LUOGU_UID,
      origin: "https://www.luogu.com.cn",
      fetchPage: luoguFetcher,
      perPage: 3,
    })
    check((await source.remoteCount()) === 5, "OJ page source reports remote_count=5")
    const phases = []
    const runResult = await mod.runSync({
      client,
      token,
      source,
      requestId: "sim-request-happy-0001",
      onProgress: (progress) => phases.push(progress.phase),
    })
    check(runResult.status === "completed", "runSync completes")
    check(runResult.state.pages_received === 2, "status reports 2 pages received")
    check(runResult.state.records_received === 5, "status reports 5 records received")
    check(
      phases.includes("starting") && phases.includes("syncing") && phases.includes("completed"),
      "progress phases: starting -> syncing -> completed",
    )
    check(
      state.seen.protocolVersions.size === 1 && state.seen.protocolVersions.has("1"),
      "all requests carry X-Plugin-Protocol-Version: 1",
    )
    check(state.seen.startTokens.has(state.deviceToken), "sync-sessions carries X-Plugin-Token")
    check(
      state.seen.sessionTokens.size >= 1 &&
        [...state.seen.sessionTokens].every((value) => value.startsWith("sim-session-token-")),
      "pages carry X-Plugin-Session-Token",
    )
    check(state.seen.digests.length >= 2, "one digest per submitted page")

    /* -------------------- 4) 断点续传/重放（pause -> resume） -------------- */
    section("sync: pause -> resume from server expected_page (replay 200)")
    let pauseOnce = false
    const resumeSource = mod.createOjPageSource({
      platform: "LUOGU",
      account: LUOGU_UID,
      origin: "https://www.luogu.com.cn",
      fetchPage: makeLuoguFetcher(luoguRecords(5), 3),
      perPage: 3,
    })
    const firstRun = await mod.runSync({
      client,
      token,
      source: resumeSource,
      requestId: "sim-request-resume-0002",
      shouldPause: () => pauseOnce,
      onProgress: (progress) => {
        if (progress.pagesReceived >= 1) pauseOnce = true
      },
    })
    check(firstRun.status === "paused", "pause stops after first page")
    check(firstRun.continuation.expectedPage === 2, "continuation points to page 2")
    const replay = await client.createSyncSession({
      token,
      platform: "LUOGU",
      requestId: "sim-request-resume-0002",
      perPage: 3,
      remoteCount: 5,
    })
    check(replay.replayed === true, "same request_id replays existing session (HTTP 200)")
    check(replay.session.expected_page === 2, "replayed session resumes at expected_page=2")
    const secondRun = await mod.runSync({
      client,
      token,
      source: resumeSource,
      requestId: "sim-request-resume-0002",
      session: firstRun.continuation,
    })
    check(
      secondRun.status === "completed" && secondRun.state.records_received === 5,
      "resume completes remaining records",
    )

    /* ------------------------- 5) restart（I-167 语义） ------------------- */
    section("sync: restart on next_expected_page=1 (page content changed, client rescan)")
    state.flags.restartOnPage = 2
    const restartResult = await mod.runSync({
      client,
      token,
      source: mod.createOjPageSource({
        platform: "LUOGU",
        account: LUOGU_UID,
        origin: "https://www.luogu.com.cn",
        fetchPage: makeLuoguFetcher(luoguRecords(5), 3),
        perPage: 3,
      }),
      requestId: "sim-request-restart-0003",
    })
    check(restartResult.status === "completed", "restart run completes")
    check(restartResult.progress.restarts === 1, "client counts exactly 1 restart")
    check(
      state.seen.submittedPages.filter((page) => page === 1).length >= 2,
      "page 1 submitted twice after restart",
    )

    /* ---------------------------- 6) 失败路径 ----------------------------- */
    section("errors: 401 / 426 / 429 / 409 restart exceeded / 422 digest")
    state.flags.revokeToken = true
    let unauthorizedError = null
    try {
      await client.createSyncSession({
        token: "revoked-token",
        platform: "LUOGU",
        requestId: "sim-request-401-0004",
        perPage: 3,
        remoteCount: 5,
      })
    } catch (error) {
      unauthorizedError = error
    }
    check(
      unauthorizedError instanceof mod.PluginApiError && unauthorizedError.kind === "unauthorized",
      "401 maps to unauthorized",
    )
    const unauthorizedInfo = mod.describeSyncError(unauthorizedError)
    check(
      unauthorizedInfo.message.includes("重新授权") && unauthorizedInfo.cooldown === false,
      "401 gives re-authorize hint",
    )
    state.flags.revokeToken = false

    state.flags.minProtocol = 2
    let upgradeError = null
    try {
      await client.claim({ claimCode: registered.claim_code })
    } catch (error) {
      upgradeError = error
    }
    check(
      upgradeError instanceof mod.PluginApiError && upgradeError.kind === "upgrade-required",
      "426 maps to upgrade-required",
    )
    check(
      mod.describeSyncError(upgradeError).message.includes("升级"),
      "426 tells user to upgrade script",
    )
    state.flags.minProtocol = 1

    state.flags.rateLimitStart = true
    let rateError = null
    try {
      await client.createSyncSession({
        token,
        platform: "LUOGU",
        requestId: "sim-request-429-0005",
        perPage: 3,
        remoteCount: 5,
      })
    } catch (error) {
      rateError = error
    }
    check(
      rateError instanceof mod.PluginApiError && rateError.kind === "rate-limited",
      "429 maps to rate-limited",
    )
    check(rateError.retryAfterSeconds === 3, "429 keeps Retry-After seconds")
    const rateInfo = mod.describeSyncError(rateError, 1000)
    check(
      rateInfo.cooldown === true && rateInfo.retryAt === 4000,
      "429 becomes cooldown with retryAt",
    )

    const failureSession = await client.createSyncSession({
      token,
      platform: "LUOGU",
      requestId: "sim-request-409-0006",
      perPage: 3,
      remoteCount: 5,
    })
    state.flags.restartExceededPage = 1
    let restartExceededError = null
    try {
      await client.submitPage({
        sessionToken: failureSession.session.session_token,
        sessionId: failureSession.session.session_id,
        page: 1,
        records: luoguRecords(3).map((record) => ({
          external_submit_id: "err-" + record.id,
          problem_key: record.problem.pid,
          verdict: "AC",
          submitted_at: new Date(record.submitTime * 1000).toISOString(),
        })),
        hasNext: true,
      })
    } catch (error) {
      restartExceededError = error
    }
    check(mod.isSyncRestartExceeded(restartExceededError), "409 SYNC_RESTART_EXCEEDED detected")
    check(
      mod.describeSyncError(restartExceededError).message.includes("重启次数已达上限"),
      "restart exceeded gives stop-and-retry hint",
    )
    state.flags.restartExceededPage = null

    const digestSession = await client.createSyncSession({
      token,
      platform: "LUOGU",
      requestId: "sim-request-422-0007",
      perPage: 3,
      remoteCount: 5,
    })
    let digestError = null
    try {
      await client.submitPage({
        sessionToken: digestSession.session.session_token,
        sessionId: digestSession.session.session_id,
        page: 1,
        records: [
          {
            external_submit_id: "1",
            problem_key: "P1",
            verdict: "AC",
            submitted_at: "2026-12-08T15:00:00.000Z",
          },
        ],
        hasNext: true,
        digest: "0".repeat(64),
      })
    } catch (error) {
      digestError = error
    }
    check(
      digestError instanceof mod.PluginApiError && digestError.kind === "unprocessable",
      "422 digest mismatch maps to unprocessable",
    )

    /* ------------------------------ 7) QOJ 链路 --------------------------- */
    section("sync: QOJ mock page (HTML parser + verdict/time mapping)")
    const qojFetcher = makeQojFetcher()
    const qojAccount = await mod.discoverOjAccount({
      platform: "QOJ",
      origin: "https://qoj.ac",
      fetchPage: qojFetcher,
    })
    check(qojAccount === "alice", "QOJ current user discovered from page header")
    const qojSource = mod.createOjPageSource({
      platform: "QOJ",
      account: "alice",
      origin: "https://qoj.ac",
      fetchPage: qojFetcher,
      perPage: 3,
    })
    check((await qojSource.remoteCount()) === 5, "QOJ remote_count=5 (walked 2 pages)")
    const qojResult = await mod.runSync({
      client,
      token,
      source: qojSource,
      requestId: "sim-request-qoj-0008",
    })
    check(
      qojResult.status === "completed" && qojResult.state.records_received === 5,
      "QOJ sync completes with 5 records",
    )
    const qojPageOne = await qojSource.fetchPage(1)
    check(qojPageOne.records[0].verdict === "AC", "QOJ Accepted -> AC")
    check(qojPageOne.records[1].verdict === "WRONG_ANSWER", "QOJ Wrong Answer -> WRONG_ANSWER")
    check(
      qojPageOne.records[0].submitted_at === "2026-12-08T15:00:00.000Z",
      "QOJ Asia/Shanghai time -> UTC ISO",
    )
    let challengeError = null
    try {
      await mod.discoverOjAccount({
        platform: "QOJ",
        origin: "https://qoj.ac",
        fetchPage: async (url) => ({ url, status: 200, text: "<html>Just a moment...</html>" }),
      })
    } catch (error) {
      challengeError = error
    }
    check(
      challengeError instanceof mod.OjPageError && challengeError.code === "CHALLENGE",
      "QOJ human-verification page stops without retry",
    )

    let mismatchError = null
    try {
      await mod
        .createOjPageSource({
          platform: "LUOGU",
          account: "999999",
          origin: "https://www.luogu.com.cn",
          fetchPage: makeLuoguFetcher(luoguRecords(3), 3),
          perPage: 3,
        })
        .fetchPage(1)
    } catch (error) {
      mismatchError = error
    }
    check(
      mismatchError instanceof mod.OjPageError && mismatchError.code === "ACCOUNT_MISMATCH",
      "Luogu page of another uid is rejected (no data written)",
    )

    /* --------------------------- 8) 自动同步节流 ------------------------- */
    section("policy: auto-sync interval (0=off, default 6h, max 12h)")
    check(mod.normalizeAutoSyncHours(0) === 0, "0 hours keeps auto-sync off")
    check(mod.normalizeAutoSyncHours(99) === 6, "invalid interval falls back to 6h")
    check(
      mod.shouldAutoSync({ hours: 6, lastSuccessfulSyncAt: 0, now: 6 * 60 * 60 * 1000 }) === true,
      "6h elapsed triggers auto-sync",
    )
    const hourMs = 60 * 60 * 1000
    check(
      mod.shouldAutoSync({ hours: 6, lastSuccessfulSyncAt: 10, now: 10 + hourMs }) === false,
      "1h elapsed does not trigger auto-sync",
    )
  } finally {
    await fake.close()
  }

  console.log("")
  console.log("[sim] checks passed: " + passed + ", failed: " + failures.length)
  if (failures.length > 0) {
    console.log("[sim] failures:")
    for (const failure of failures) console.log("  - " + failure)
    process.exitCode = 1
  } else {
    console.log("[sim] RESULT: PASS (claim -> token -> start -> page -> status)")
  }
}

main().catch((error) => {
  console.error("[sim] ERROR: " + (error && error.stack ? error.stack : String(error)))
  process.exitCode = 1
})
