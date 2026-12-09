import { Buffer } from "node:buffer"
import { createHash, randomBytes } from "node:crypto"
import { readFile } from "node:fs/promises"
import type { APIRequestContext, APIResponse, Page } from "@playwright/test"
import { test, expect, apiLogin, csrfHeaders, newIsolatedPage, STACK, BACKEND } from "./fixtures"

/**
 * W5-14 / W6-07 e2e：W5（CUL / CNT / EXP）三条业务链路的真栈走查。
 *
 * 真栈口径（与 chain.spec / w4-task-team.spec 一致）：真后端二进制 + 真 PostgreSQL 16 +
 * 真 scs 会话 / CSRF / River worker；本文件不 route.fulfill 任何业务响应，/api 代理只是把
 * 浏览器流量转到随机端口后端（见 e2e/fixtures.ts）。
 *
 * 覆盖：
 *   ① 文化：学生投稿（编辑器）→ 教师审核台通过 → 详情页点赞（计数 0→1，API 复核 PUBLISHED/liked）
 *   ② 群发：教师 /broadcasts/new 发送（202 入队）→ River fan-out → 学生 /messages/notifications
 *      看到未读 → 点开自动标已读（API 复核 read_at + unread-counts 归零）
 *   ③ 导出：学生 /me/exports 创建 USER/CSV → 轮询到 SUCCEEDED → 点下载拿到非空 CSV（BOM+表头）
 *
 * 账号策略（08 §2.2/§2.3：栈只 seed 管理员，没有预置学生/教师）：
 *   beforeAll 里用**真实接口**造数据 —— 管理员 API 登录 → 写教师邀请码配置 →
 *   roster-imports 上传 CSV 并 COMMITTED → claim-registrations 认领学生 →
 *   teacher-registrations 邀请码注册教师。之后所有业务动作都走 UI。
 */

/** seed 管理员口令（与 e2e-stack.sh / fixtures 默认值一致），chain.spec ① 会把它改掉。 */
const SEED_ADMIN_PASS = STACK.adminPass
/** chain.spec ① 改密后的口令（w4-task-team.spec 也认这一档）。 */
const CHAIN_ADMIN_PASS = "e2eAdminPass456!"
/** w4-task-team.spec 在「第一次登录就撞上强制改密」时会改成这一档（防御只跑 w4 的栈）。 */
const W4_ADMIN_PASS = "w4E2eAdminPass456!"
const ADMIN_PASS_CANDIDATES = [SEED_ADMIN_PASS, CHAIN_ADMIN_PASS, W4_ADMIN_PASS]

const RUN = `${Date.now().toString(36)}${Math.floor(Math.random() * 1000).toString(36)}`
const SUFFIX = RUN.slice(-6)

const STUDENT = {
  id: "",
  studentId: `22${String(Date.now()).slice(-7)}${Math.floor(Math.random() * 10)}`,
  name: `W5学生${SUFFIX}`,
  username: `w5_student_${RUN}`,
  password: "w5StudentPass123!",
}
const TEACHER = {
  username: `w5_teacher_${RUN}`,
  name: `W5真栈教师${SUFFIX}`,
  password: "w5TeacherPass123!",
}
const INVITE_CODE = `w5-e2e-invite-${RUN}`
const CLASS_NAME = `W5真栈${RUN}`

const ARTICLE_TITLE = `W5 真栈投稿 ${RUN}`
const ARTICLE_SUMMARY = "真栈 e2e：投稿 → 审核 → 点赞"
const ARTICLE_BODY = "## 真栈 e2e 正文\n\n**算法心得**：这条链路真的写进了 PostgreSQL。"
const BROADCAST_TITLE = `W5 真栈群发 ${RUN}`
const BROADCAST_BODY = "全体同学：**W5 真栈群发正文**"

interface AdminSetup {
  ctx: APIRequestContext
  csrf: string
}

/** playwright 夹具的最小结构（beforeAll 里用 worker 级 playwright.request 建独立会话）。 */
interface RequestFactory {
  request: { newContext: (options: { baseURL: string }) => Promise<APIRequestContext> }
}

interface StudentFixture {
  id: string
  api: APIRequestContext
  csrf: string
}

let admin: AdminSetup
let student: StudentFixture

test.describe.configure({ mode: "serial" })

/** 状态码断言：失败时把响应体带出来，避免只看到 "expected 201, got 422"。 */
async function expectStatus(response: APIResponse, want: number, what: string): Promise<void> {
  const body = await response.text()
  expect(response.status(), `${what} → ${response.status()}：${body.slice(0, 600)}`).toBe(want)
}

/** UI 登录：失败时断言信息里带 URL，便于定位是 401 还是守卫重定向。 */
async function uiLogin(page: Page, username: string, password: string): Promise<void> {
  await page.goto("/login")
  await page.locator('input[name="username"]').fill(username)
  await page.locator('input[name="password"]').fill(password)
  await page.getByRole("button", { name: "登录" }).click()
  await expect(page, `${username} 登录后应离开 /login（实际 ${page.url()}）`).not.toHaveURL(
    /\/login/,
    { timeout: 20_000 },
  )
}

/**
 * 管理员 API 会话：兼容 fresh 栈（seed 口令 + 强制改密）与 chain/w4 已改密的栈。
 * 返回可直接写私有接口的 {ctx, csrf}。
 */
async function openAdminSession(playwright: RequestFactory): Promise<AdminSetup> {
  const ctx = await playwright.request.newContext({ baseURL: BACKEND })
  for (const password of ADMIN_PASS_CANDIDATES) {
    const response = await ctx.post("/api/auth/session", {
      data: { username: STACK.adminUser, password },
    })
    if (response.status() === 401) continue
    const body = await response.text()
    expect(
      response.status(),
      `管理员 ${STACK.adminUser} 登录 → ${response.status()}：${body.slice(0, 300)}`,
    ).toBe(200)
    let session = JSON.parse(body) as { csrf_token: string; must_change_password: boolean }
    if (session.must_change_password) {
      // fresh 栈：seed 口令必须改密后才放行私有接口（08 §2.1-6 / 403 FAILED_PRECONDITION）。
      const changed = await ctx.patch("/api/auth/password", {
        headers: csrfHeaders(session.csrf_token),
        data: { current_password: password, new_password: CHAIN_ADMIN_PASS },
      })
      await expectStatus(changed, 204, "PATCH /api/auth/password（解除强制改密）")
      const logout = await ctx.delete("/api/auth/session", {
        headers: csrfHeaders(session.csrf_token),
      })
      await expectStatus(logout, 204, "DELETE /api/auth/session（改密后重新登录）")
      const relogin = await ctx.post("/api/auth/session", {
        data: { username: STACK.adminUser, password: CHAIN_ADMIN_PASS },
      })
      const reloginBody = await relogin.text()
      expect(
        relogin.status(),
        `改密后管理员重新登录 → ${relogin.status()}：${reloginBody.slice(0, 300)}`,
      ).toBe(200)
      session = JSON.parse(reloginBody) as { csrf_token: string; must_change_password: boolean }
      expect(session.must_change_password).toBe(false)
    }
    return { ctx, csrf: session.csrf_token }
  }
  throw new Error(
    `管理员 ${STACK.adminUser} 的候选口令全部被拒绝（${ADMIN_PASS_CANDIDATES.join(" / ")}）：` +
      "本 spec 需要 fresh e2e 栈，或提供 E2E_ADMIN_PASS",
  )
}

/** 管理员写教师邀请码配置（值 = {salt, hash}，hash = SHA-256(saltBytes ‖ 邀请码)，08 §2.3）。 */
async function configureTeacherInvite(session: AdminSetup): Promise<void> {
  const salt = randomBytes(16).toString("hex")
  const hash = createHash("sha256")
    .update(Buffer.concat([Buffer.from(salt, "hex"), Buffer.from(INVITE_CODE, "utf8")]))
    .digest("hex")
  const response = await session.ctx.patch("/api/system-configs/register.invite_code.teacher", {
    headers: csrfHeaders(session.csrf),
    data: { value: { salt, hash } },
  })
  await expectStatus(response, 200, "PATCH /api/system-configs/register.invite_code.teacher")
}

/** 管理员上传 CSV 名单并提交（08 §2.4），提交后学生才能 claim-register。 */
async function importRoster(session: AdminSetup): Promise<void> {
  const csv =
    "学号,姓名,学院,专业,班级\n" +
    `${STUDENT.studentId},${STUDENT.name},信息学院,软件工程,${CLASS_NAME}\n`
  const upload = await session.ctx.post("/api/roster-imports", {
    headers: { "X-CSRF-Token": session.csrf },
    multipart: {
      kind: "ADMIN",
      file: {
        name: `w5-e2e-${RUN}.csv`,
        mimeType: "text/csv",
        buffer: Buffer.from(csv, "utf8"),
      },
    },
  })
  const uploadBody = await upload.text()
  expect(
    upload.status(),
    `POST /api/roster-imports → ${upload.status()}：${uploadBody.slice(0, 600)}`,
  ).toBe(201)
  const batch = JSON.parse(uploadBody) as { id: string }
  expect(batch.id).toBeTruthy()

  const commit = await session.ctx.patch(`/api/roster-imports/${batch.id}`, {
    headers: csrfHeaders(session.csrf),
    data: { status: "COMMITTED" },
  })
  await expectStatus(commit, 200, `PATCH /api/roster-imports/${batch.id}（COMMITTED）`)
}

test.beforeAll(async ({ playwright }) => {
  admin = await openAdminSession(playwright)
  await configureTeacherInvite(admin)
  await importRoster(admin)

  const anonymous = await playwright.request.newContext({ baseURL: BACKEND })
  try {
    const claim = await anonymous.post("/api/auth/claim-registrations", {
      data: {
        student_id: STUDENT.studentId,
        name: STUDENT.name,
        username: STUDENT.username,
        password: STUDENT.password,
      },
    })
    const claimBody = await claim.text()
    expect(
      claim.status(),
      `POST /api/auth/claim-registrations → ${claim.status()}：${claimBody.slice(0, 600)}`,
    ).toBe(201)
    STUDENT.id = (JSON.parse(claimBody) as { id: string }).id

    const teacher = await anonymous.post("/api/auth/teacher-registrations", {
      data: {
        invite_code: INVITE_CODE,
        username: TEACHER.username,
        name: TEACHER.name,
        password: TEACHER.password,
      },
    })
    const teacherBody = await teacher.text()
    expect(
      teacher.status(),
      `POST /api/auth/teacher-registrations → ${teacher.status()}：${teacherBody.slice(0, 600)}`,
    ).toBe(201)
  } finally {
    await anonymous.dispose()
  }

  // 学生 API 会话：只用于「后端事实」复核（页面断言之外的第二条证据）。
  const studentApi = await playwright.request.newContext({ baseURL: BACKEND })
  const studentCsrf = await apiLogin(studentApi, STUDENT.username, STUDENT.password)
  student = { id: STUDENT.id, api: studentApi, csrf: studentCsrf }
})

test.afterAll(async () => {
  await student?.api.dispose()
  await admin?.ctx.dispose()
})

test("① 文化：学生编辑器投稿 → 教师审核台通过 → 详情页点赞（0→1）", async ({
  page,
  browser,
  serverErrors,
}) => {
  const studentSession = await newIsolatedPage(browser)
  const studentErrors = studentSession.serverErrors
  try {
    await uiLogin(page, TEACHER.username, TEACHER.password)
    await uiLogin(studentSession.page, STUDENT.username, STUDENT.password)

    // ---- 段 1：学生投稿（UI 编辑器，落库后 201 + PENDING） ----
    await studentSession.page.goto("/culture/new")
    await expect(studentSession.page.getByRole("heading", { name: "投稿" })).toBeVisible()
    await studentSession.page.getByTestId("editor-category").selectOption("NOTE")
    await studentSession.page.getByTestId("editor-title").fill(ARTICLE_TITLE)
    await studentSession.page.getByTestId("editor-summary").fill(ARTICLE_SUMMARY)
    await studentSession.page.locator(".md-textarea").fill(ARTICLE_BODY)
    await studentSession.page.getByTestId("editor-submit").click()

    await expect(studentSession.page).toHaveURL(/\/culture\/[0-9a-f-]{36}$/, { timeout: 20_000 })
    const articleId = new URL(studentSession.page.url()).pathname.split("/").pop() ?? ""
    expect(articleId).toMatch(/^[0-9a-f-]{36}$/)
    await expect(studentSession.page.getByTestId("detail-title")).toHaveText(ARTICLE_TITLE)
    // 学生自己的待审文章：详情页必须显示「待审核」状态徽标（作者可见，08 §2.13）。
    await expect(studentSession.page.getByTestId("detail-status")).toHaveText("待审核")

    // ---- 段 2：教师审核台通过（UI 点按 → PATCH status=PUBLISHED） ----
    await page.goto("/culture/review")
    await expect(page.getByRole("heading", { name: "文化审核台" })).toBeVisible()
    const reviewRow = page.getByTestId("review-row").filter({ hasText: ARTICLE_TITLE })
    await expect(reviewRow).toBeVisible({ timeout: 20_000 })
    await reviewRow.getByRole("button", { name: "通过" }).click()
    await page.getByTestId("review-dialog-submit").click()
    await expect(page.getByTestId("review-notice")).toContainText("已通过")
    await expect(reviewRow).toHaveCount(0, { timeout: 20_000 })

    // ---- 段 3：后端事实（不是只有 UI 变了） ----
    const published = await student.api.get(`/api/culture/articles/${articleId}`)
    await expectStatus(published, 200, `GET /api/culture/articles/${articleId}`)
    const article = (await published.json()) as {
      status: string
      published_at: string | null
      liked: boolean
      like_count: number
    }
    expect(article.status, "教师通过后文章必须真的 PUBLISHED").toBe("PUBLISHED")
    expect(article.published_at, "发布必须有 published_at").toBeTruthy()
    expect(article).toMatchObject({ liked: false, like_count: 0 })

    // ---- 段 4：详情页点赞（UI 点按 → PUT /likes） ----
    await studentSession.page.goto(`/culture/${articleId}`)
    await expect(studentSession.page.getByTestId("detail-title")).toHaveText(ARTICLE_TITLE)
    await expect(studentSession.page.getByTestId("detail-like-count")).toHaveText("点赞 0")
    const likeButton = studentSession.page.getByTestId("detail-like")
    await expect(likeButton).toHaveText(/点赞 0/)
    await likeButton.click()
    await expect(likeButton).toHaveText(/已点赞 1/)
    await expect(likeButton).toHaveAttribute("aria-pressed", "true")
    await expect(studentSession.page.getByTestId("detail-like-count")).toHaveText("点赞 1")

    // ---- 段 5：点赞结果真的落库（详情接口回读） ----
    const liked = await student.api.get(`/api/culture/articles/${articleId}`)
    await expectStatus(liked, 200, "GET /api/culture/articles/{id}（点赞后）")
    expect(await liked.json()).toMatchObject({ status: "PUBLISHED", liked: true, like_count: 1 })
  } finally {
    await studentSession.context.close()
  }

  expect(serverErrors.entries, serverErrors.entries.join("\n")).toEqual([])
  expect(studentErrors.entries, studentErrors.entries.join("\n")).toEqual([])
})

test("② 群发：教师 /broadcasts/new 发送 → 学生消息中心看到未读 → 自动标已读", async ({
  page,
  browser,
  serverErrors,
}) => {
  const studentSession = await newIsolatedPage(browser)
  const studentErrors = studentSession.serverErrors
  try {
    // ---- 段 1：教师发送群发（UI，202 入队 + 轮询 sent 投递） ----
    await uiLogin(page, TEACHER.username, TEACHER.password)
    await page.goto("/broadcasts/new")
    await expect(page.getByRole("heading", { name: "发送群发消息" })).toBeVisible()
    await page.getByTestId("broadcast-title").fill(BROADCAST_TITLE)
    await page.locator(".md-textarea").fill(BROADCAST_BODY)
    await page.getByTestId("broadcast-submit").click()
    await expect(page.getByTestId("queued")).toBeVisible({ timeout: 20_000 })
    await expect(page.getByTestId("queued")).toContainText(BROADCAST_TITLE)
    await expect(page.getByTestId("delivered")).toBeVisible({ timeout: 30_000 })

    // ---- 段 2：River fan-out 是异步的：先等学生 API 侧真的出现这条投递 ----
    await expect
      .poll(
        async () => {
          const response = await student.api.get("/api/broadcasts?scope=received&limit=20")
          if (response.status() !== 200) return `HTTP ${response.status()}`
          const body = (await response.json()) as {
            items: Array<{ id: string; title: string; read_at: string | null }>
          }
          const row = body.items.find((item) => item.title === BROADCAST_TITLE)
          if (!row) return "missing"
          return row.read_at === null ? "unread" : "read"
        },
        {
          message: "群发投递必须由 River worker 落到该学生（202 只是入队，08 §2.14-4）",
          timeout: 60_000,
          intervals: [500, 1000, 2000],
        },
      )
      .toBe("unread")

    const beforeRead = await student.api.get("/api/content/unread-counts")
    await expectStatus(beforeRead, 200, "GET /api/content/unread-counts（读前）")
    expect((await beforeRead.json()) as { broadcasts: number }).toMatchObject({ broadcasts: 1 })

    // ---- 段 3：学生消息中心看到未读并点开（UI 自动 PATCH 已读） ----
    await uiLogin(studentSession.page, STUDENT.username, STUDENT.password)
    await studentSession.page.goto("/messages/notifications")
    await expect(studentSession.page.getByRole("heading", { name: "消息中心" })).toBeVisible()
    const inboxRow = studentSession.page.getByTestId("bc-item").filter({ hasText: BROADCAST_TITLE })
    await expect(inboxRow).toBeVisible({ timeout: 20_000 })
    await expect(inboxRow.getByTestId("bc-unread")).toBeVisible()

    await inboxRow.locator("a.bhead").click()
    await expect(inboxRow.getByTestId("bc-body")).toBeVisible()
    await expect(inboxRow.getByTestId("bc-body")).toContainText("W5 真栈群发正文")
    await expect(inboxRow.getByTestId("bc-unread")).toHaveCount(0, { timeout: 20_000 })

    // ---- 段 4：后端事实：read_at 已写、未读计数归零 ----
    await expect
      .poll(
        async () => {
          const response = await student.api.get("/api/broadcasts?scope=received&limit=20")
          if (response.status() !== 200) return `HTTP ${response.status()}`
          const body = (await response.json()) as {
            items: Array<{ title: string; read_at: string | null }>
          }
          const row = body.items.find((item) => item.title === BROADCAST_TITLE)
          return row?.read_at ?? null
        },
        { message: "点开条目后后端 read_at 必须写入", timeout: 20_000 },
      )
      .not.toBeNull()

    const afterRead = await student.api.get("/api/content/unread-counts")
    await expectStatus(afterRead, 200, "GET /api/content/unread-counts（读后）")
    expect((await afterRead.json()) as { broadcasts: number }).toMatchObject({ broadcasts: 0 })
  } finally {
    await studentSession.context.close()
  }

  expect(serverErrors.entries, serverErrors.entries.join("\n")).toEqual([])
  expect(studentErrors.entries, studentErrors.entries.join("\n")).toEqual([])
})

test("③ 导出：学生 /me/exports 创建 USER/CSV → 轮询 SUCCEEDED → 下载非空文件", async ({
  page,
  serverErrors,
}) => {
  await uiLogin(page, STUDENT.username, STUDENT.password)
  await page.goto("/me/exports")
  await expect(page.getByRole("heading", { name: "我的导出" })).toBeVisible()

  // ---- 段 1：新建导出（模态框默认 USER/CSV，学生本人记录） ----
  await page.getByTestId("exports-new").click()
  const dialog = page.getByRole("dialog", { name: "新建导出" })
  await expect(dialog).toBeVisible()
  await expect(page.getByTestId("export-target-type")).toHaveValue("USER")
  await page.getByTestId("export-submit").click()
  await expect(dialog).toHaveCount(0, { timeout: 20_000 })

  // ---- 段 2：页面轮询到可下载（QUEUED/RUNNING → SUCCEEDED） ----
  const downloadButton = page.getByTestId("download").first()
  await expect(downloadButton).toBeVisible({ timeout: 90_000 })
  await expect(page.getByText("已完成").first()).toBeVisible()

  // ---- 段 3：后端事实：作业 SUCCEEDED、可下载、字节数 > 0 ----
  interface ExportJobRow {
    id: string
    target_type: string
    format: string
    status: string
    rows: number
    bytes: number
    downloadable: boolean
  }
  let exportJob: ExportJobRow | null = null
  await expect
    .poll(
      async () => {
        const response = await student.api.get("/api/export-jobs?limit=20")
        if (response.status() !== 200) return `HTTP ${response.status()}`
        const body = (await response.json()) as { items: ExportJobRow[] }
        exportJob = body.items.find((item) => item.target_type === "USER") ?? null
        return exportJob?.status ?? "missing"
      },
      { message: "导出作业必须由 River worker 跑到终态", timeout: 90_000, intervals: [1000, 2000] },
    )
    .toBe("SUCCEEDED")
  expect(exportJob, "必须能在导出列表里找到刚创建的作业").not.toBeNull()
  const finishedJob = exportJob as unknown as ExportJobRow
  expect(finishedJob.format).toBe("CSV")
  expect(finishedJob.bytes).toBeGreaterThan(0)
  expect(finishedJob.downloadable).toBe(true)

  // ---- 段 4：点「下载」拿到真实文件（Playwright download 事件） ----
  const downloadPromise = page.waitForEvent("download", { timeout: 30_000 })
  await downloadButton.click()
  const download = await downloadPromise
  expect(await download.failure()).toBeNull()
  expect(download.suggestedFilename()).toMatch(/\.csv$/)
  const filePath = await download.path()
  expect(filePath, "下载必须有落盘文件").toBeTruthy()
  const bytes = await readFile(filePath as string)
  expect(bytes.byteLength, "下载文件不能是空文件").toBeGreaterThan(0)
  // CSV 含 UTF-8 BOM 与固定表头（08 §2.15 / W5-14 导出契约）。
  expect(bytes.subarray(0, 3).toString("hex")).toBe("efbbbf")
  expect(bytes.toString("utf8")).toContain("提交时间,平台,题号,题名,题目链接,状态")

  // ---- 段 5：同一文件走后端下载接口复核（200 + 非空） ----
  const fileResponse = await student.api.get(`/api/export-jobs/${finishedJob.id}/file`)
  await expectStatus(fileResponse, 200, "GET /api/export-jobs/{id}/file")
  expect((await fileResponse.body()).byteLength).toBeGreaterThan(0)

  expect(serverErrors.entries, serverErrors.entries.join("\n")).toEqual([])
})
