/**
 * 生成客户端的唯一 HTTP 入口（ADR-013 / 00 §6-2）。
 *
 * - openapi-fetch：类型来自 src/api/gen/types.ts（生成，禁止手改）；页面/feature 不直接 fetch/axios。
 * - credentials: "same-origin" —— 会话是 HttpOnly Cookie（ADR-001），前端不碰 token。
 * - CSRF：非安全方法自动带 X-CSRF-Token（值来自 GET /api/auth/session 的 csrf_token，双提交）。
 * - problem：4xx/5xx 统一解析成 Problem（见 ./problem.ts），页面只拿领域错误。
 * - 401：清空会话并跳 /login?redirect=…（登录/会话接口自身豁免，防死循环）。
 * - X-Request-ID：响应头透传，用于前端日志与后端日志串联。
 */
import createClient, { type Middleware } from "openapi-fetch"
import type { paths } from "@/api/gen/types"
import { isProblem, toProblem, type Problem } from "./problem"

/** 可注入的副作用（便于 MSW/单测替换，不读全局 router 实例） */
export interface ClientHooks {
  /** 取当前 CSRF token（内存中，来自会话接口或登录响应） */
  getCsrfToken: () => string | null
  /** 401 时调用（由 app 层注入跳登录；返回 false 表示已处理） */
  onUnauthenticated: (problem: Problem) => void
  /** 每次响应都调用（调试/观测用） */
  onTrace?: (traceId: string, path: string) => void
}

let hooks: ClientHooks = {
  getCsrfToken: () => null,
  onUnauthenticated: () => {},
}

/**
 * 生成契约把 X-CSRF-Token 声明为必填 header（components/security.yaml），
 * 但真实值只在运行时才有。feature api 层用它把 header 形状补全；
 * 中间件仍会以 store 里的最新 token 覆盖（两者同源，不会冲突）。
 */
export const currentCsrfToken = (): string => hooks.getCsrfToken() ?? ""

/** app 启动时注入真实实现（必须在首次请求前调用） */
export const configureClient = (next: ClientHooks): void => {
  hooks = next
}

/** 不需要 401 跳转的路径（登录/会话探测/登出，避免死循环） */
const AUTH_EXEMPT_PATHS = new Set<string>([
  "/api/auth/session",
  "/api/auth/claim-registrations",
  "/api/auth/teacher-registrations",
])

const isSafeMethod = (method: string): boolean =>
  ["GET", "HEAD", "OPTIONS", "TRACE"].includes(method.toUpperCase())

const traceIdOf = (response: Response): string => response.headers.get("x-request-id") || ""

/** CSRF 中间件：只对不安全方法加头；没有 token 时不加（让后端 403，由页面提示刷新） */
const csrfMiddleware: Middleware = {
  async onRequest({ request }) {
    if (isSafeMethod(request.method)) return request
    const token = hooks.getCsrfToken()
    if (token) request.headers.set("X-CSRF-Token", token)
    return request
  },
}

/** 统一错误与观测中间件：把非 2xx 归一到 Problem，并在 401 时通知 app 层 */
const problemMiddleware: Middleware = {
  async onResponse({ request, response }) {
    const traceId = traceIdOf(response)
    hooks.onTrace?.(traceId, request.url)
    if (response.ok) return response

    // 只对 problem+json 或 JSON 体解析；binary 下载（导出文件）走 200 分支
    const contentType = response.headers.get("content-type") || ""
    if (!contentType.includes("json")) return response

    const body: unknown = await response
      .clone()
      .json()
      .catch(() => null)
    const problem = isProblem(body) ? body : toProblem(body, response.status)
    if (problem.status === 0) problem.status = response.status
    if (!problem.trace_id) problem.trace_id = traceId

    const path = new URL(request.url, "http://placeholder").pathname
    if (problem.status === 401 && !AUTH_EXEMPT_PATHS.has(path)) {
      hooks.onUnauthenticated(problem)
    }
    // 把 problem 挂到 Response 上，供 feature api 层直接取用（不重复解析）
    ;(response as Response & { problem?: Problem }).problem = problem
    return response
  },
}

/** 从响应（或 body）取 Problem；非错误响应返回 null */
export const problemOf = (response: Response, body?: unknown): Problem | null => {
  const attached = (response as Response & { problem?: Problem }).problem
  if (attached) return attached
  if (response.ok) return null
  return isProblem(body) ? body : toProblem(body, response.status)
}

/** 生成客户端（路径类型来自 OpenAPI；feature api 层在这里做传输转换） */
export const client = createClient<paths>({
  baseUrl: "",
  credentials: "same-origin",
  headers: { Accept: "application/json" },
})

client.use(csrfMiddleware)
client.use(problemMiddleware)

/** 读原始响应头里的 trace id（日志/错误提示用） */
export const traceIdOfResponse = traceIdOf

/** /healthz 探活结果（非契约端点：状态 + 原始文本 + 解析出的 JSON） */
export interface HealthzResult {
  ok: boolean
  status: number
  body: string
  json: unknown
}

/**
 * GET /healthz（A11 运维页）。
 *
 * 该端点不在 OpenAPI 契约内（W0-14 手写挂载，见 root.yaml 头注），因此生成客户端没有它的路径类型。
 * 这里复用同一个 openapi-fetch 实例（Cookie / trace / problem 中间件一致），只把路径放宽；
 * 注意 Nginx 只反代 /api/*；生产 Nginx 模板对 /healthz 显式 404（仅本机直连 200），
 * 但网关未渲染该规则时可能落到 SPA 兜底返回 index.html（200 + HTML）——
 * 调用方必须结合 JSON 解析结果判断，不能只看 status==200。
 */
export const fetchHealthz = async (): Promise<HealthzResult> => {
  const raw = client as unknown as {
    GET: (path: string, init: { parseAs: "text" }) => Promise<{ data?: string; response: Response }>
  }
  try {
    const { data, response } = await raw.GET("/healthz", { parseAs: "text" })
    const body = typeof data === "string" ? data : ""
    let parsed: unknown = null
    try {
      parsed = body ? JSON.parse(body) : null
    } catch {
      parsed = null
    }
    return { ok: response.ok, status: response.status, body, json: parsed }
  } catch {
    return { ok: false, status: 0, body: "", json: null }
  }
}
