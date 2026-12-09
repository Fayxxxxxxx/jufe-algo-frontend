/**
 * 登录 Cookie 判定与安全跳转的纯工具。
 *
 * 背景：navigator.cookieEnabled 只代表浏览器总体开关，无法反映 SameSite/Secure/隐私模式等
 * 对具体 Cookie 的拦截；移动端浏览器、无痕模式、远程/云环境还可能完全丢弃 Set-Cookie。
 * 这里只保留无副作用的判定函数（Cookie 可用性、本地主机、HTTPS 跳转判定、站内跳转校验），
 * 浏览器侧探测与跳转由调用方自行接入；当前 greenfield 登录由 auth store 直接调 /api/auth/session。
 */

export type CookieBlockReason = "ok" | "insecure" | "disabled" | "blocked"

export interface CookieAvailability {
  ok: boolean
  reason: CookieBlockReason
}

/**
 * 根据页面协议、浏览器 Cookie 开关与测试 Cookie 写入结果判定可用性。
 * 抽成纯函数便于单测；三个输入由调用方采集后传入。
 */
export function evaluateCookieAvailability(input: {
  protocol: string
  cookieEnabled: boolean
  testCookieWritable: boolean
}): CookieAvailability {
  if (input.protocol !== "https:") return { ok: false, reason: "insecure" }
  if (!input.cookieEnabled) return { ok: false, reason: "disabled" }
  if (!input.testCookieWritable) return { ok: false, reason: "blocked" }
  return { ok: true, reason: "ok" }
}

/** 只允许站内相对路径跳转，防止 redirect 参数被利用做开放重定向。 */
export function safeRedirectPath(raw: unknown, fallback = "/"): string {
  const text = typeof raw === "string" ? raw.trim() : ""
  if (!text) return fallback
  if (!text.startsWith("/") || text.startsWith("//") || text.includes("\\\\")) return fallback
  return text
}

/** 本地开发主机名（这类主机没有 HTTPS 证书，不能强制跳 https）。 */
export function isLocalHostname(hostname: string): boolean {
  // 去掉 IPv6 的方括号：[::1] -> ::1
  const host = String(hostname || "")
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, "")
  return host === "localhost" || host === "127.0.0.1" || host === "::1"
}

/**
 * 是否应该把当前页面整页替换到同源 HTTPS。
 * 抽成纯函数便于单测：只有「http 且非本地环境且非开发模式」才跳，
 * 否则本地 npm run dev 打开 http://127.0.0.1:3000/login 会被跳到没有证书的
 * https://127.0.0.1:3000 并直接 ERR_SSL_PROTOCOL_ERROR；线上 HTTPS 不受影响。
 */
export function shouldRedirectToSecurePage(input: {
  protocol: string
  hostname: string
  dev: boolean
}): boolean {
  if (input.dev) return false
  if (input.protocol !== "http:") return false
  return !isLocalHostname(input.hostname)
}
