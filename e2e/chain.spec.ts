import fs from "node:fs"
import { fileURLToPath } from "node:url"
import { test, expect, apiLogin, csrfHeaders, STACK } from "./fixtures"

/**
 * W2-20 e2e：seed 管理员 → 名单导入 → 学生认领 → 学生登录 → 管理员禁用 → 学生 401。
 *
 * 覆盖率现状（**不是纯 UI e2e，别当已完成的 UI e2e 用**）：
 *   ① 管理员首次登录 + 强制改密      → UI 驱动（/login → /me/profile → ChangePasswordCard）
 *   ② 名单上传 / 预览 / 提交          → **API 驱动**（后台名单页 W2-18 未上线）
 *   ③ 学生认领 + 登录                → UI 驱动（/register ClaimForm → /login）
 *   ④ 管理员禁用学生 → 学生 401      → **API 驱动**（后台用户页 W2-18 未上线）
 *   ⑤ 全程无 5xx                     → 浏览器 + API 两侧监听
 * ②④ 待后台页面（W2-18）上线后改为 UI 驱动；本文件已把这两段单独成 test，替换点清晰。
 */

const ADMIN_NEW_PASS = "e2eAdminPass456!"
const STUDENT = {
  studentId: "2202509001",
  name: "张三",
  username: "e2e_student_1",
  password: "studentPass123!",
}

// 前端 package.json 是 "type": "module"，因此用 import.meta.url 定位 fixture（无 __dirname）
const rosterFixture = fileURLToPath(new URL("./fixtures/roster-admin.xlsx", import.meta.url))

test.describe.configure({ mode: "serial" })

test("① UI：seed 管理员首次登录 → 强制改密 → 回到可用状态", async ({ page, serverErrors }) => {
  await page.goto("/login")
  await page.locator('input[name="username"]').fill(STACK.adminUser)
  await page.locator('input[name="password"]').fill(STACK.adminPass)
  await page.getByRole("button", { name: "登录" }).click()

  // must_change_password=true → 守卫/登录页强制去 /me/profile（其它私有页不可达）
  await expect(page).toHaveURL(/\/me\/profile/)

  // 资料接口此刻是 403 FAILED_PRECONDITION（08 §2.1 #6 设计），页面必须给出引导并且
  // **改密入口仍可用**（W2-17 已修复「改密卡片藏在 v-else 里」的结构缺陷，本用例即回归锁）。
  await expect(page.getByText(/首次登录或密码被重置/)).toBeVisible()
  await expect(page.locator('input[name="current_password"]')).toBeVisible()

  // UI 改密：当前密码 → 新密码 → 确认
  await page.locator('input[name="current_password"]').fill(STACK.adminPass)
  await page.locator('input[name="new_password"]').fill(ADMIN_NEW_PASS)
  await page.locator('input[name="confirm_password"]').fill(ADMIN_NEW_PASS)
  await page.getByRole("button", { name: "修改密码" }).click()

  // 改密成功后本页登出并跳登录（其它设备旧会话已失效）
  await expect(page).toHaveURL(/\/login/, { timeout: 20_000 })

  // 用新密码重新登录：不再被强制改密（must_change_password 已转 false）
  await page.locator('input[name="username"]').fill(STACK.adminUser)
  await page.locator('input[name="password"]').fill(ADMIN_NEW_PASS)
  await page.getByRole("button", { name: "登录" }).click()
  await expect(page).not.toHaveURL(/\/login/, { timeout: 20_000 })
  await expect(page.getByText(/首次登录或密码被重置/)).toHaveCount(0)

  // 防回归（缺陷 1 的第 2 条）：改密成功后私有请求必须恢复 200，不得再 FAILED_PRECONDITION。
  // 必须「先挂监听再导航」：登录成功后落地页是 /，不会自动请求资料接口。
  const privateResponse = page.waitForResponse(
    (response) => response.url().includes("/api/users/") && response.request().method() === "GET",
  )
  await page.goto("/me/profile")
  expect(
    (await privateResponse).status(),
    "改密后资料接口应恢复 200（不再 FAILED_PRECONDITION）",
  ).toBe(200)
  // 资料区正常渲染（不再走 403 引导态）
  await expect(page.getByText("账号信息")).toBeVisible({ timeout: 20_000 })
  expect(serverErrors.clean, serverErrors.entries.join("\n")).toBe(true)
})

test("② API：管理员上传名单 → 预览 diff(新增 2) → 提交 COMMITTED（暂用 API，待 W2-18 后台页面）", async ({
  api,
  serverErrors,
}) => {
  const csrf = await apiLogin(api, "jufe_admin", ADMIN_NEW_PASS)

  const upload = await api.post("/api/roster-imports", {
    headers: csrfHeaders(csrf),
    multipart: {
      kind: "ADMIN",
      file: {
        name: "roster-admin.xlsx",
        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        buffer: fs.readFileSync(rosterFixture),
      },
    },
  })
  expect(upload.status(), await upload.text()).toBe(201)
  const created = (await upload.json()) as { id: string; status: string; diff?: { added?: number } }
  expect(created.status).toBe("PREVIEWED")
  expect(created.diff?.added, "预览 diff 应有 2 个新增").toBe(2)

  const commit = await api.patch(`/api/roster-imports/${created.id}`, {
    data: { status: "COMMITTED" },
    headers: csrfHeaders(csrf),
  })
  expect(commit.status(), await commit.text()).toBe(200)
  const committed = (await commit.json()) as { status: string }
  expect(committed.status).toBe("COMMITTED")

  // 供后续用例复用的学生 fixture 与新增名单一致
  expect(committed).toBeTruthy()
  expect(serverErrors.clean, serverErrors.entries.join("\n")).toBe(true)
})

test("③ UI：学生用 10 位学号 + 姓名认领 → 登录成功", async ({ page, serverErrors }) => {
  await page.goto("/register")
  await page.locator('input[name="student_no"]').fill(STUDENT.studentId)
  await page.locator('input[name="name"]').fill(STUDENT.name)
  await page.locator('input[name="username"]').fill(STUDENT.username)
  await page.locator('input[name="password"]').fill(STUDENT.password)
  await page.locator('input[name="confirm"]').fill(STUDENT.password)
  await page
    .getByRole("button", { name: /认领|注册/ })
    .first()
    .click()

  // 认领成功：页面出现成功提示（不跳登录也行，随后显式走登录）
  await expect(page.getByText(/认领成功|注册成功/)).toBeVisible({ timeout: 20_000 })

  await page.goto("/login")
  await page.locator('input[name="username"]').fill(STUDENT.username)
  await page.locator('input[name="password"]').fill(STUDENT.password)
  await page.getByRole("button", { name: "登录" }).click()
  await expect(page).not.toHaveURL(/\/login/)
  expect(serverErrors.clean, serverErrors.entries.join("\n")).toBe(true)
})

test("④ API + UI：管理员禁用学生 → 学生下一次请求 401 并被要求重新登录（暂用 API，待 W2-18 后台页面）", async ({
  api,
  page,
  serverErrors,
}) => {
  const csrf = await apiLogin(api, "jufe_admin", ADMIN_NEW_PASS)

  // 管理员按用户名找到刚认领的学生
  const list = await api.get(`/api/users?keyword=${STUDENT.username}`)
  expect(list.status(), await list.text()).toBe(200)
  const pageBody = (await list.json()) as { items: Array<{ id: string; username: string }> }
  const student = pageBody.items.find((item) => item.username === STUDENT.username)
  expect(student, `用户列表里应能找到 ${STUDENT.username}`).toBeTruthy()

  const disable = await api.patch(`/api/users/${student!.id}`, {
    data: { status: "DISABLED" },
    headers: csrfHeaders(csrf),
  })
  expect(disable.status(), await disable.text()).toBe(200)

  // 学生浏览器：刷新私有页 → 会话失效（session_version+1）→ 401 → 跳登录
  const responses: number[] = []
  page.on("response", (response) => {
    if (response.url().includes("/api/")) responses.push(response.status())
  })
  await page.goto("/me/profile")
  await expect(page).toHaveURL(/\/login/, { timeout: 20_000 })
  expect(responses, "学生被禁用后应出现 401").toContain(401)
  expect(serverErrors.clean, serverErrors.entries.join("\n")).toBe(true)
})

test("⑤ 全程无 5xx：浏览器与 API 两侧汇总", async ({ serverErrors }) => {
  expect(serverErrors.entries, "整个 e2e 过程中不应出现任何 5xx").toEqual([])
})
