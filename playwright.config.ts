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
 *
 * CI（.github/workflows/e2e.yml）里没有 e2e-stack.sh 的前置条件，但前端仍要有人起：
 * 设 E2E_WEB_SERVER=1 时由 Playwright 托管前端 dev server（端口取自 E2E_BASE_URL）。本地不设
 * 该开关时行为与之前完全一致（外部栈先起好，本配置只连它）。
 *
 * 缺 env 时不在配置加载阶段 throw（否则本机连 --list 都跑不了）：真正执行用例前由
 * e2e/global-setup.ts 校验并给出可操作错误；--list 不触发 globalSetup。
 */
const baseURL = process.env.E2E_BASE_URL
const backendURL = process.env.E2E_BACKEND_URL
const hasStack = Boolean(baseURL && backendURL)

/** E2E_WEB_SERVER=1：Playwright 自己起前端 dev server（CI 用）；未设置时沿用外部栈。 */
const startWebServer = process.env.E2E_WEB_SERVER === "1"
const frontendPort = baseURL ? new URL(baseURL).port || "80" : "4173"

export default defineConfig({
  testDir: "./e2e",
  // 缺 env 时在「执行前」而不是「加载配置时」失败（X1：--list 必须可用）。
  globalSetup: "./e2e/global-setup.ts",
  // 链路必须串行：同一个库里 a→b→c→d 有严格先后依赖（管理员改密 → 名单 → 认领 → 禁用）。
  fullyParallel: false,
  workers: 1,
  // 不重试：e2e 要的是「确定性」；偶发失败应修根因，而不是靠重试掩盖。
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  // CI 额外产出 HTML 报告（失败时随 test-results 一起作为 artifact 上传）；本地仍只看 list。
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
  },
  // vite dev server 托管（与 e2e-stack.sh 本地口径一致：dev 更接近开发态，无需先 build）。
  webServer:
    startWebServer && hasStack
      ? {
          command: `npm run dev -- --host 127.0.0.1 --port ${frontendPort} --strictPort`,
          url: baseURL,
          reuseExistingServer: false,
          timeout: 180_000,
          stdout: "pipe",
          stderr: "pipe",
        }
      : undefined,
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
})
