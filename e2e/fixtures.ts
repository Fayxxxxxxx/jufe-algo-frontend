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

/* ---------------- 管理员登录（多 spec 串行共用一个栈） ---------------- */

/**
 * 管理员口令候选（按 CI 实际执行顺序排列，减少登录限流 5/min 的消耗）：
 *   1. chain.spec ① 一定会把 seed 口令改成它（CI 里 chain.spec 先跑）；
 *   2. fresh 栈的 seed 口令（首次登录会被强制改密）；
 *   3. w4-task-team.spec 单独跑时可能留下的口令。
 */
export const ADMIN_PASS_CANDIDATES = ["e2eAdminPass456!", ADMIN_PASS, "w4E2eAdminPass456!"]

/** 强制改密时统一改成这个口令，后续 spec 命中候选列表第一条即可。 */
export const ADMIN_TARGET_PASS = "e2eAdminPass456!"

/** UI 登录尝试：成功离开 /login 返回 true；失败（401/429/停在表单）返回 false。 */
export async function attemptLogin(
  page: Page,
  username: string,
  password: string,
): Promise<boolean> {
  await page.goto("/login")
  await page.locator('input[name="username"]').fill(username)
  await page.locator('input[name="password"]').fill(password)
  await page.getByRole("button", { name: "登录" }).click()
  await page
    .waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 15_000 })
    .catch(() => {})
  return !new URL(page.url()).pathname.startsWith("/login")
}

/**
 * 管理员 UI 登录：兼容「fresh 栈首次登录强制改密」与「前面的 spec 已改密」两种状态。
 * 返回最终可用的口令（供 APIRequestContext 复用）。
 */
export async function loginAdminUI(page: Page): Promise<string> {
  for (const candidate of ADMIN_PASS_CANDIDATES) {
    if (!(await attemptLogin(page, ADMIN_USER, candidate))) continue
    if (!page.url().includes("/me/profile")) return candidate
    // 强制改密页（08 §2.1-6）：改成统一目标口令，再回登录页用新口令登录。
    await page.locator('input[name="current_password"]').fill(candidate)
    await page.locator('input[name="new_password"]').fill(ADMIN_TARGET_PASS)
    await page.locator('input[name="confirm_password"]').fill(ADMIN_TARGET_PASS)
    await page.getByRole("button", { name: "修改密码" }).click()
    await expect(page).toHaveURL(/\/login/, { timeout: 20_000 })
    if (await attemptLogin(page, ADMIN_USER, ADMIN_TARGET_PASS)) return ADMIN_TARGET_PASS
    throw new Error("管理员改密后仍无法登录（e2e 栈状态异常）")
  }
  throw new Error(
    `管理员 ${ADMIN_USER} 的候选口令全部被拒绝（${ADMIN_PASS_CANDIDATES.join(" / ")}）：` +
      "本 spec 需要 fresh e2e 栈，或用 E2E_ADMIN_PASS 覆盖 seed 口令",
  )
}

/**
 * 管理员 API 会话：返回可写私有接口的 CSRF token。
 * 与 loginAdminUI 同口径：候选口令 → 强制改密 → 重新登录拿新 token。
 */
export async function loginAdminApi(request: APIRequestContext): Promise<string> {
  for (const candidate of ADMIN_PASS_CANDIDATES) {
    const response = await request.post("/api/auth/session", {
      data: { username: ADMIN_USER, password: candidate },
    })
    if (response.status() === 401) continue
    const body = await response.text()
    expect(
      response.status(),
      `管理员 ${ADMIN_USER} API 登录 → ${response.status()}：${body.slice(0, 300)}`,
    ).toBe(200)
    const session = JSON.parse(body) as { csrf_token: string; must_change_password: boolean }
    if (!session.must_change_password) return session.csrf_token

    const changed = await request.patch("/api/auth/password", {
      headers: csrfHeaders(session.csrf_token),
      data: { current_password: candidate, new_password: ADMIN_TARGET_PASS },
    })
    const changedBody = await changed.text()
    expect(
      changed.status(),
      `PATCH /api/auth/password（解除强制改密）→ ${changed.status()}：${changedBody.slice(0, 300)}`,
    ).toBe(204)
    const logout = await request.delete("/api/auth/session", {
      headers: csrfHeaders(session.csrf_token),
    })
    expect(logout.status(), "改密后登出旧会话应 204").toBe(204)
    const relogin = await request.post("/api/auth/session", {
      data: { username: ADMIN_USER, password: ADMIN_TARGET_PASS },
    })
    const reloginBody = await relogin.text()
    expect(
      relogin.status(),
      `改密后重新登录 → ${relogin.status()}：${reloginBody.slice(0, 300)}`,
    ).toBe(200)
    const again = JSON.parse(reloginBody) as {
      csrf_token: string
      must_change_password: boolean
    }
    expect(again.must_change_password).toBe(false)
    return again.csrf_token
  }
  throw new Error(
    `管理员 ${ADMIN_USER} 的候选口令全部被拒绝（${ADMIN_PASS_CANDIDATES.join(" / ")}）`,
  )
}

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
      // 文件上传（multipart/form-data）有三条死路与一条正路（W7 e2e 三轮 run 实测）：
      //  · route.fetch 重放：CDP 的请求体快照里没有文件字节（只有 multipart 头），
      //    重放后 file part 为空 → 后端 400「缺少文件。」；
      //  · route.continue({url: 后端}) ：URL 跨源后 Chromium 把 Sec-Fetch-Site 改成 same-site，
      //    后端 CrossOriginProtection 判成跨站 → 403「跨站请求已被拒绝。」；
      //  · 覆盖 headers 同样不行（Origin 覆盖被忽略，且丢掉 Sec-Fetch-Site）。
      // 正路：route.continue() 保持同源 URL，让前端 dev server 的 /api 代理原样转发
      // （vite.config.ts server.proxy 指向 127.0.0.1:8000，changeOrigin 只改 Host）。
      // 浏览器侧是真正的同源请求（Sec-Fetch-Site: same-origin），后端放行，文件字节完整。
      // 代价：该分支要求后端就在 127.0.0.1:8000（CI 满足；本地 e2e-stack.sh 的随机端口
      // 栈不支持 UI 文件上传，直接报清晰错误而不是伪造成功）。
      const contentType = String(headers["content-type"] ?? "")
      if (contentType.startsWith("multipart/form-data")) {
        if (BACKEND.replace(/\/$/, "") !== "http://127.0.0.1:8000") {
          throw new Error(
            "e2e 文件上传需要后端在 127.0.0.1:8000（借前端 dev server 的 /api 代理转发），" +
              `当前 E2E_BACKEND_URL=${BACKEND}；e2e-stack.sh 的随机端口栈请改用 API 级上传`,
          )
        }
        await route.continue()
        return
      }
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
