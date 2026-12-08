import { defineConfig, devices } from "@playwright/test"

/**
 * Playwright 配置（W2-20 e2e）。
 *
 * 栈由 juxfe-algo-backend/scripts/e2e-stack.sh 起（一次性库 + migrate + seed + serve + vite dev），
 * 本配置只读环境变量：
 *   E2E_BASE_URL     前端地址（必填，例 http://127.0.0.1:5189）
 *   E2E_BACKEND_URL  后端地址（必填，例 http://127.0.0.1:18342）
 * 也可用 E2E_STACK_FILE 指向 stack.json，由 fixtures 解析（见 e2e/fixtures.ts）。
 *
 * 为什么不用 config.webServer 起后端：后端需要一次性库 + migrate + seed，逻辑都在壳脚本；
 * 前端 prompt 也不需要 preview（vite dev 更接近开发态，且无需 build 产物）。
 */
const baseURL = process.env.E2E_BASE_URL
const backendURL = process.env.E2E_BACKEND_URL

if (!baseURL || !backendURL) {
  throw new Error(
    "e2e: 缺少 E2E_BASE_URL / E2E_BACKEND_URL —— 先跑 bash juxfe-algo-backend/scripts/e2e-stack.sh up",
  )
}

export default defineConfig({
  testDir: "./e2e",
  // 链路必须串行：同一个库里 a→b→c→d 有严格先后依赖（管理员改密 → 名单 → 认领 → 禁用）。
  fullyParallel: false,
  workers: 1,
  // 不重试：e2e 要的是「确定性」；偶发失败应修根因，而不是靠重试掩盖。
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
})
