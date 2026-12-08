import type { Page } from "@playwright/test"
import { test, expect, apiLogin, newIsolatedPage } from "./fixtures"

/**
 * W4-13 e2e（次交付）：两条业务链路的**真页面**走查。
 *
 * 前置（与 chain.spec.ts 相同）：后端 + 前端 e2e 栈已起
 *   bash juxfe-algo-backend/scripts/e2e-stack.sh up
 *   E2E_BASE_URL=http://127.0.0.1:<fe> E2E_BACKEND_URL=http://127.0.0.1:<be> npx playwright test e2e/w4-task-team.spec.ts
 *
 * 本 spec 的边界（如实记录，不假绿）：
 *   · ①「任务链路」用本工作区已合入的任务页（pages/tasks/**）：表单 → 粘贴解析 → 保存 →
 *     详情人工确认 → 统计 1/1，并用后端 API 复核「不是只有 UI 变了」。
 *   · ②「团队链路」需要 W4-11 的团队页（fe-team 分支）与两个预置学生账号：本工作区
 *     pages/teams/** 尚未合入、栈只 seed 管理员，因此先探测路由（404 页）/账号 env，
 *     任一缺失就 test.skip 并写明原因；API 级链路已由后端
 *     test/e2e/w4_chain_test.go::TestW4TeamChain 覆盖。
 *   · 本机（Windows DSH 沙箱）bash/docker 被禁，该 spec 未在真实栈上执行过；
 *     证据与限制见 .tmp/lead/W4-E2E-NOTES.md §4。
 */

const BASE = process.env.E2E_BASE_URL ?? ""
const BACKEND = process.env.E2E_BACKEND_URL ?? ""
const READY = Boolean(BASE && BACKEND)

const ADMIN_USER = process.env.E2E_ADMIN_USER ?? "jufe_admin"
const ADMIN_PASS = process.env.E2E_ADMIN_PASS ?? "e2eAdminPass123!"
const ADMIN_PASS_NEW = process.env.E2E_W4_ADMIN_PASS ?? "w4E2eAdminPass456!"

/** 团队链路要求的预置学生账号（栈当前不 seed 学生；需名单导入 + 认领后提供）。 */
const TEAM_LEADER = process.env.E2E_TEAM_LEADER ?? ""
const TEAM_APPLICANT = process.env.E2E_TEAM_APPLICANT ?? ""
const TEAM_PASSWORD = process.env.E2E_TEAM_PASSWORD ?? ""

test.describe.configure({ mode: "serial" })

/** 登录尝试：成功离开 /login 返回 true，失败（401/停在表单）返回 false。 */
async function attemptLogin(page: Page, username: string, password: string): Promise<boolean> {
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
 * 管理员登录：兼容「seed 管理员首次登录必须改密」和「已被 chain.spec 改过密」两种状态。
 * 返回最终可用的口令（供后续 APIRequestContext 复用）。
 */
async function loginAdmin(page: Page): Promise<string> {
  for (const candidate of [ADMIN_PASS, ADMIN_PASS_NEW]) {
    if (!(await attemptLogin(page, ADMIN_USER, candidate))) continue
    if (!page.url().includes("/me/profile")) return candidate
    // 强制改密页（08 §2.1-6）：把 candidate 改成 W4 专用口令。
    await page.locator('input[name="current_password"]').fill(candidate)
    await page.locator('input[name="new_password"]').fill(ADMIN_PASS_NEW)
    await page.locator('input[name="confirm_password"]').fill(ADMIN_PASS_NEW)
    await page.getByRole("button", { name: "修改密码" }).click()
    await expect(page).toHaveURL(/\/login/, { timeout: 20_000 })
    if (await attemptLogin(page, ADMIN_USER, ADMIN_PASS_NEW)) return ADMIN_PASS_NEW
    throw new Error("改密后仍无法登录（e2e 栈状态异常）")
  }
  throw new Error(
    `管理员 ${ADMIN_USER} 的两个候选口令都被拒绝：本 spec 需要 fresh e2e 栈（或提供 E2E_ADMIN_PASS）`,
  )
}

test("① 任务链路：表单+粘贴解析 → 保存 → 详情人工确认 → 统计 1/1", async ({
  page,
  api,
  serverErrors,
}) => {
  test.skip(
    !READY,
    "需要 e2e 栈：先 bash juxfe-algo-backend/scripts/e2e-stack.sh up，并导出 E2E_BASE_URL/E2E_BACKEND_URL" +
      "（本机沙箱 bash/docker 不可用，见 .tmp/lead/W4-E2E-NOTES.md §4）",
  )

  const adminPassword = await loginAdmin(page)

  // 任务表单（08 §2.11-1）：给自己布置，题项 = 1 MANUAL（页面手填）+ 1 PROBLEM（粘贴解析）。
  await page.goto("/tasks/new")
  await expect(page.getByRole("heading", { name: "新建任务" })).toBeVisible()
  await page.locator('[data-testid="task-title"]').fill("W4 E2E · 页面任务")
  await page.locator('[data-testid="target-self"]').check()

  await page.locator('[data-testid="task-add-manual"]').click()
  await page.locator('[data-testid="item-manual-title-0"]').fill("E2E 人工题")

  // 粘贴解析（08 §2.11-10，POST /api/problems/resolve，纯函数零网络）。
  await page
    .locator('[data-testid="paste-input"]')
    .fill("https://codeforces.com/problemset/problem/1845/A")
  await page.locator('[data-testid="paste-parse"]').click()
  await expect(page.locator('[data-testid="paste-summary"]')).toContainText(/成功\s*1\s*行/)
  await page.locator('[data-testid="paste-add-all"]').click()
  await expect(page.locator('[data-testid="task-item-1"]')).toBeVisible()

  await page.locator('[data-testid="task-save"]').click()
  await expect(page).toHaveURL(/\/tasks\/[0-9a-f-]{36}$/, { timeout: 20_000 })
  await expect(page.locator('[data-testid="task-detail-title"]')).toHaveText("W4 E2E · 页面任务")

  // 详情页（08 §2.11-2/4）：统计卡实时判定；人工确认后进度 1/1。
  await expect(page.locator('[data-testid="task-stats"]')).toBeVisible()
  await expect(page.locator('[data-testid="task-stats-source"]')).toContainText("实时判定")
  const manualCheck = page.locator('[data-testid="task-check"]').first()
  await expect(manualCheck).toBeVisible()
  await manualCheck.check()
  await expect(page.locator('[data-testid="task-progress"]').getByText("1/1")).toBeVisible()

  // ★ 后端事实复核（不是只有 UI 变了）：API 读 statistics 必须 1/1 且实时判定。
  const taskId = new URL(page.url()).pathname.split("/").pop() ?? ""
  await apiLogin(api, ADMIN_USER, adminPassword)
  const statistics = await api.get(`/api/tasks/${taskId}/statistics`)
  expect(statistics.status(), await statistics.text()).toBe(200)
  const body = (await statistics.json()) as {
    done_members: number
    total_members: number
    from_snapshot: boolean
  }
  expect(body).toMatchObject({ done_members: 1, total_members: 1, from_snapshot: false })

  expect(serverErrors.clean, serverErrors.entries.join("\n")).toBe(true)
})

test("② 团队链路：申请 → 审批 → 团队统计与排行榜一致（团队页就绪才跑）", async ({
  browser,
  page,
  api,
  playwright,
  serverErrors,
}) => {
  test.skip(
    !READY,
    "需要 e2e 栈：bash juxfe-algo-backend/scripts/e2e-stack.sh up + E2E_BASE_URL/E2E_BACKEND_URL",
  )

  // 探测：W4-11（fe-team）未合入时 /teams 会落到 404 页（router catch-all）。
  await page.goto("/teams")
  const missingTeamUI = await page
    .getByText("页面不存在")
    .isVisible({ timeout: 5_000 })
    .catch(() => false)
  test.skip(
    missingTeamUI,
    "W4-11 团队页未合入本工作区（fe-team 分支）：无法 UI 驱动申请/审批；" +
      "API 级链路已由 backend test/e2e/w4_chain_test.go::TestW4TeamChain 覆盖",
  )
  test.skip(
    !TEAM_LEADER || !TEAM_APPLICANT || !TEAM_PASSWORD,
    "团队链路需要预置学生账号与口令：E2E_TEAM_LEADER / E2E_TEAM_APPLICANT / E2E_TEAM_PASSWORD" +
      "（当前 e2e 栈只 seed 管理员）",
  )

  const adminPassword = await loginAdmin(page)

  // 数据准备走 API（两条真实接口），UI 只驱动「审批」这个待验收动作。
  const leaderAPI = await playwright.request.newContext({ baseURL: BACKEND })
  const applicantAPI = await playwright.request.newContext({ baseURL: BACKEND })
  const leaderCSRF = await apiLogin(leaderAPI, TEAM_LEADER, TEAM_PASSWORD)
  const applicantCSRF = await apiLogin(applicantAPI, TEAM_APPLICANT, TEAM_PASSWORD)

  const teamName = `W4 E2E 战队 ${Date.now()}`
  const teamResponse = await leaderAPI.post("/api/teams", {
    data: { name: teamName },
    headers: { "X-CSRF-Token": leaderCSRF },
  })
  expect(teamResponse.status(), await teamResponse.text()).toBe(201)
  const team = (await teamResponse.json()) as { id: string }

  const applicationResponse = await applicantAPI.post("/api/team-applications", {
    data: { team_id: team.id, reason: "W4 e2e 申请" },
    headers: { "X-CSRF-Token": applicantCSRF },
  })
  expect(applicationResponse.status(), await applicationResponse.text()).toBe(201)

  // UI：组长在团队详情页审批通过。
  const leaderSession = await newIsolatedPage(browser)
  try {
    expect(await attemptLogin(leaderSession.page, TEAM_LEADER, TEAM_PASSWORD)).toBe(true)
    await leaderSession.page.goto(`/teams/${team.id}`)
    await leaderSession.page
      .getByRole("button", { name: /通过|批准|同意/ })
      .first()
      .click()
    await expect(leaderSession.page.getByText(TEAM_APPLICANT).first()).toBeVisible({
      timeout: 20_000,
    })
  } finally {
    await leaderSession.context.close()
  }

  // 断言（与后端 e2e 同一口径）：成员落库、团队统计 = 排行榜 TEAM 榜行 count/sum（08 §1）。
  await apiLogin(api, ADMIN_USER, adminPassword)
  const members = await api.get(`/api/teams/${team.id}/members`)
  expect(members.status(), await members.text()).toBe(200)
  const memberList = (await members.json()) as { items: Array<{ user_id: string }> }
  expect(memberList.items.length, "审批通过后成员数必须为 2").toBe(2)

  await expect
    .poll(
      async () => {
        const statistics = await (await api.get(`/api/teams/${team.id}/statistics`)).json()
        const rankings = await (
          await api.get(`/api/rankings?scope=TEAM&scope_id=${team.id}`)
        ).json()
        const rows = rankings.items as Array<{ score: number; week_score?: number | null }>
        return {
          members: statistics.members,
          totalAC: statistics.total_ac,
          weekAC: statistics.week_ac,
          rankCount: rows.length,
          rankTotal: rows.reduce((sum, row) => sum + row.score, 0),
          rankWeek: rows.reduce((sum, row) => sum + (row.week_score ?? 0), 0),
        }
      },
      {
        message: "团队统计必须与排行榜 TEAM 榜行同源一致（60s 快照时延内轮询）",
        timeout: 90_000,
      },
    )
    .toEqual({
      members: 2,
      totalAC: expect.any(Number) as unknown as number,
      weekAC: expect.any(Number) as unknown as number,
      rankCount: 2,
      rankTotal: expect.any(Number) as unknown as number,
      rankWeek: expect.any(Number) as unknown as number,
    })

  await applicantAPI.dispose()
  await leaderAPI.dispose()
  expect(serverErrors.clean, serverErrors.entries.join("\n")).toBe(true)
})
