import {
  test as base,
  expect,
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test"

/**
 * e2e fixtures（W2-20）。
 *
 * 关键设计：/api 的流量在浏览器层被代理到随机端口后端。
 * 原因：前端 vite dev 的 /api 代理硬编码 127.0.0.1:8000（vite.config.ts 不是本任务写域），
 * 而 e2e 栈要求后端随机高位端口（避免与本地 8000/18000 冲突）。路由只匹配 /api/**：
 * 静态资源、HMR、页面导航都不受影响。代理用 route.fetch + route.fulfill 原样透传
 * 后端的状态码/响应头/响应体（不吞 4xx/5xx），所以测试能观察到真实状态码。
 */

const BACKEND = process.env.E2E_BACKEND_URL as string
const FRONTEND = process.env.E2E_BASE_URL as string
const ADMIN_USER = process.env.E2E_ADMIN_USER ?? "jufe_admin"
const ADMIN_PASS = process.env.E2E_ADMIN_PASS ?? "e2eAdminPass123!"

/** 栈的管理员凭据（由 e2e-stack.sh 与 fixtures 共用默认值；可用 env 覆盖）。 */
export const STACK = { adminUser: ADMIN_USER, adminPass: ADMIN_PASS }

/** 记录任何 5xx（浏览器 + API 两条路径），用例结束时断言为空。 */
export class ServerErrorLog {
  readonly entries: string[] = []
  add(source: string, url: string, status: number, body: string): void {
    if (status >= 500) this.entries.push(`[${source}] ${status} ${url} :: ${body.slice(0, 300)}`)
  }
  get clean(): boolean {
    return this.entries.length === 0
  }
}

export const test = base.extend<{
  api: APIRequestContext
  serverErrors: ServerErrorLog
}>({
  // 直连后端的 API 上下文：用于「后台页面尚未上线」的两段链路（名单导入、禁用用户）。
  // 该段暂用 API 驱动，待后台页面（W2-18，正在另一路开发）上线后改为 UI 驱动。
  api: async ({ playwright }, use) => {
    const context = await playwright.request.newContext({ baseURL: BACKEND })
    await use(context)
    await context.dispose()
  },

  serverErrors: async ({ page }, use) => {
    const log = new ServerErrorLog()
    page.on("response", async (response) => {
      if (!response.url().includes("/api/")) return
      if (response.status() < 500) return
      let body: string
      try {
        body = await response.text()
      } catch {
        body = "<unreadable>"
      }
      log.add("browser", response.url(), response.status(), body)
    })
    await use(log)
  },

  // 只代理真正的 API 路径：用 predicate 按 pathname 前缀判断，不能用 glob（通配写法会误伤源码模块）
  // （glob 会把 /src/shared/api/client.ts 这类源码模块也当成 API 拦截，导致页面白屏——实测踩到）。
  // 保持同源语义（浏览器认为仍在前端 origin），cookie 正常存取。
  page: async ({ page }, use) => {
    await installApiProxy(page)
    await use(page)
  },
})

export { expect }

/** 登录辅助：走真实 /api/auth/session，返回 csrf_token 并让 APIContext 持有会话 cookie。 */
export async function apiLogin(
  api: APIRequestContext,
  username: string,
  password: string,
): Promise<string> {
  const response = await api.post("/api/auth/session", { data: { username, password } })
  expect(
    response.status(),
    `login ${username} 应 200，实际 ${response.status()}: ${await response.text()}`,
  ).toBe(200)
  const body = (await response.json()) as { csrf_token: string }
  expect(body.csrf_token).toBeTruthy()
  return body.csrf_token
}

/** 目前后端 CSRF 是双提交：非安全方法必须带 X-CSRF-Token。 */
export function csrfHeaders(csrf: string): Record<string, string> {
  return { "X-CSRF-Token": csrf }
}

export { BACKEND, FRONTEND, ADMIN_USER, ADMIN_PASS }

/**
 * 把浏览器里的 /api/** 转发到 e2e 后端（随机端口）。
 *
 * 抽成导出函数：UI 驱动的用例需要「另开一个浏览器上下文」（管理员与学生在同一 context 会
 * 互相顶掉会话），新 context 的 page 也要装上同一套代理与 Origin 改写。
 */
export async function installApiProxy(page: Page): Promise<void> {
  await page.route(
    (url) => url.pathname.startsWith("/api/"),
    async (route) => {
      const request = route.request()
      const url = new URL(request.url())
      const upstream = BACKEND + url.pathname + url.search
      // 后端启用了 net/http.CrossOriginProtection：它比对 Origin 与 Host。代理后 Host 变了
      // （指向随机端口后端），必须把 Origin 改写成后端 origin、并去掉浏览器带来的 Host，
      // 否则所有非安全方法（登录/改密/上传）都会被判为「跨站请求」403（实测踩到）。
      const headers = { ...request.headers() }
      delete headers.host
      headers.origin = BACKEND
      // route.fetch 保留 method/body，并把后端的真实状态码/响应头原样带回来（不吞 4xx/5xx）。
      const response = await route.fetch({ url: upstream, headers })
      await route.fulfill({ response })
    },
  )
}

/** 给任意 page 挂 5xx 监听（隔离上下文的 page 也要挂，否则 ⑤ 只覆盖一半流量） */
export function attachServerErrors(page: Page): ServerErrorLog {
  const log = new ServerErrorLog()
  page.on("response", async (response) => {
    if (!response.url().includes("/api/")) return
    if (response.status() < 500) return
    let body: string
    try {
      body = await response.text()
    } catch {
      body = "<unreadable>"
    }
    log.add("browser", response.url(), response.status(), body)
  })
  return log
}

/** 开一个独立浏览器上下文（管理员/学生互不覆盖会话），并装好 API 代理 */
export async function newIsolatedPage(
  browser: Browser,
): Promise<{ context: BrowserContext; page: Page; serverErrors: ServerErrorLog }> {
  const context = await browser.newContext({ baseURL: FRONTEND })
  const page = await context.newPage()
  await installApiProxy(page)
  const serverErrors = attachServerErrors(page)
  return { context, page, serverErrors }
}
