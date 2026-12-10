/**
 * e2e 执行前的前置校验（B1 / X1）。
 *
 * playwright.config.ts 在加载阶段不再 throw（否则本机连 `--list` 都跑不了）；
 * 缺 env 时在这里失败，报错必须能直接照做。`--list` 不会触发 globalSetup。
 */
export default async function globalSetup(): Promise<void> {
  const baseURL = process.env.E2E_BASE_URL
  const backendURL = process.env.E2E_BACKEND_URL
  if (baseURL && backendURL) return
  throw new Error(
    [
      "e2e: 缺少 E2E_BASE_URL / E2E_BACKEND_URL。",
      "本地：bash juxfe-algo-backend/scripts/e2e-stack.sh up，按输出导出这两个 env 后再跑；",
      "CI：.github/workflows/e2e.yml 已注入，无需手动设置。",
      "只想枚举用例（不需要栈）：npx playwright test --list。",
    ].join("\n"),
  )
}
