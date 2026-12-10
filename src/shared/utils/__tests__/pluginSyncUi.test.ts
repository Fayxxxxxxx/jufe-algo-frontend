/**
 * 同步进度面板（ui.ts）单测：主按钮状态机 + 动作回传。
 * Shadow DOM 的具体结构不在这里锁——产物形态交 build.mjs --check，真机交互交油猴验证清单。
 */
import { afterEach, describe, expect, it, vi } from "vitest"
import {
  cooldownText,
  mountSyncPanel,
  primaryActionFor,
  type SyncPanelView,
} from "../../../../packages/userscript/src/ui"
import { createInitialProgress, type SyncProgress } from "../../../../packages/userscript/src/sync"

const view = (overrides: Partial<SyncProgress> = {}, authorized = true): SyncPanelView => ({
  progress: { ...createInitialProgress("LUOGU"), ...overrides },
  authorized,
  platformLabel: "洛谷",
  expiresAt: "2026-12-09T00:00:00.000Z",
})

const panels: Array<{ destroy(): void }> = []

afterEach(() => {
  for (const panel of panels.splice(0)) panel.destroy()
  document.body.innerHTML = ""
})

describe("ui：主按钮状态机", () => {
  it("未授权 → 连接；已授权 → 开始同步；进行中 → 暂停；冷却 → 重试（禁用）", () => {
    expect(primaryActionFor(view({ phase: "idle" }, false))).toEqual({
      action: "connect",
      label: "连接 JUFE Algo",
      disabled: false,
    })
    expect(primaryActionFor(view({ phase: "idle" }, true)).action).toBe("sync")
    expect(primaryActionFor(view({ phase: "syncing" }, true))).toEqual({
      action: "pause",
      label: "暂停",
      disabled: false,
    })
    expect(primaryActionFor(view({ phase: "cooldown" }, true))).toEqual({
      action: "retry",
      label: "稍后重试",
      disabled: true,
    })
    expect(primaryActionFor(view({ phase: "completed" }, true)).label).toBe("再次同步")
    expect(primaryActionFor(view({ phase: "paused" }, false)).action).toBe("connect")
  })

  it("冷却倒计时文案：秒/分钟，过期后为空", () => {
    expect(cooldownText(undefined, 0)).toBe("")
    expect(cooldownText(500, 1000)).toBe("")
    expect(cooldownText(30_000, 0)).toBe("约 30 秒后可重试")
    expect(cooldownText(180_000, 0)).toBe("约 3 分钟后可重试")
  })
})

describe("ui：面板动作回传", () => {
  it("进行中点主按钮回传 pause；toggle 控制面板可见性", () => {
    const onAction = vi.fn()
    const panel = mountSyncPanel({ document, countdown: false, onAction })
    panels.push(panel)

    panel.update(view({ phase: "syncing", pagesReceived: 2, totalPages: 5 }))
    expect(panel.isOpen()).toBe(false)
    panel.toggle(true)
    expect(panel.isOpen()).toBe(true)
    const primary = panel.host.shadowRoot?.querySelector(
      '[data-action="primary"]',
    ) as HTMLButtonElement
    primary.click()
    expect(onAction).toHaveBeenCalledWith("pause")
  })

  it("已授权时忘记授权回传 forget；destroy 移除 host", () => {
    const onAction = vi.fn()
    const panel = mountSyncPanel({ document, countdown: false, onAction })
    panel.update(view({ phase: "idle" }, true))
    const forget = panel.host.shadowRoot?.querySelector(
      '[data-action="forget"]',
    ) as HTMLButtonElement
    forget.click()
    expect(onAction).toHaveBeenCalledWith("forget")
    const host = panel.host
    panel.destroy()
    expect(document.body.contains(host)).toBe(false)
  })
})

describe("ui：检查更新入口", () => {
  it("显示当前版本；点击后 busy，完成后展示结果并恢复按钮", async () => {
    let resolveUpdate: (message: string) => void = () => {}
    const onCheckUpdate = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveUpdate = resolve
        }),
    )
    const panel = mountSyncPanel({
      document,
      countdown: false,
      onAction: vi.fn(),
      version: "0.3.2",
      onCheckUpdate,
    })
    panels.push(panel)
    panel.update(view({ phase: "idle" }))
    panel.toggle(true)
    const shadow = panel.host.shadowRoot
    expect(shadow?.querySelector(".version")?.textContent).toBe("脚本版本 v0.3.2")
    const button = shadow?.querySelector('[data-action="check-update"]') as HTMLButtonElement
    expect(button.textContent).toBe("检查更新")

    button.click()
    button.click()
    expect(onCheckUpdate).toHaveBeenCalledTimes(1)
    expect(button.disabled).toBe(true)
    expect(button.textContent).toBe("检查中…")

    resolveUpdate("当前已是最新版本 v0.3.2")
    await vi.waitFor(() => expect(button.disabled).toBe(false))
    expect(button.textContent).toBe("检查更新")
    expect(shadow?.querySelector('[data-testid="update-note"]')?.textContent).toContain(
      "当前已是最新版本",
    )
  })

  it("检查失败时给出失败提示", async () => {
    const panel = mountSyncPanel({
      document,
      countdown: false,
      onAction: vi.fn(),
      onCheckUpdate: vi.fn(() => Promise.reject(new Error("network"))),
    })
    panels.push(panel)
    panel.update(view({ phase: "idle" }))
    panel.toggle(true)
    const shadow = panel.host.shadowRoot
    const button = shadow?.querySelector('[data-action="check-update"]') as HTMLButtonElement
    button.click()
    await vi.waitFor(() =>
      expect(shadow?.querySelector('[data-testid="update-note"]')?.textContent).toContain(
        "检查更新失败",
      ),
    )
    expect(button.disabled).toBe(false)
  })
})
