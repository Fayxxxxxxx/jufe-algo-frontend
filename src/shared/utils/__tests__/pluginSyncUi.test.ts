/**
 * 同步进度面板（ui.ts）单测：主按钮状态机 + Shadow DOM 渲染 + 动作回传。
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

describe("ui：面板渲染与动作", () => {
  it("渲染状态/进度/主按钮，并把点击转成 onAction", () => {
    const onAction = vi.fn()
    const panel = mountSyncPanel({
      document,
      version: "0.3.0-test",
      countdown: false,
      onAction,
    })
    panels.push(panel)

    panel.update(
      view({
        phase: "syncing",
        pagesReceived: 2,
        totalPages: 5,
        recordsReceived: 40,
        message: "正在读取第 3 页…",
      }),
    )
    expect(panel.isOpen()).toBe(false)
    const shadow = panel.host.shadowRoot as ShadowRoot
    expect(shadow.textContent).toContain("正在读取第 3 页")
    expect(shadow.textContent).toContain("已上传 2 页 / 40 条")
    const progress = shadow.querySelector("progress") as HTMLProgressElement
    expect(progress.hidden).toBe(false)
    expect(progress.max).toBe(5)
    expect(progress.value).toBe(2)
    const primary = shadow.querySelector('[data-action="primary"]') as HTMLButtonElement
    expect(primary.textContent).toBe("暂停")
    expect(primary.dataset.intent).toBe("pause")

    panel.toggle(true)
    expect(panel.isOpen()).toBe(true)
    primary.click()
    expect(onAction).toHaveBeenCalledWith("pause")

    const forget = shadow.querySelector('[data-action="forget"]') as HTMLButtonElement
    expect(forget.hidden).toBe(false)
    forget.click()
    expect(onAction).toHaveBeenCalledWith("forget")
  })

  it("未授权时不显示忘记授权；destroy 移除 host", () => {
    const panel = mountSyncPanel({ document, countdown: false, onAction: vi.fn() })
    panel.update(view({ phase: "idle", message: "未连接" }, false))
    const shadow = panel.host.shadowRoot as ShadowRoot
    expect((shadow.querySelector('[data-action="forget"]') as HTMLButtonElement).hidden).toBe(true)
    expect(shadow.textContent).toContain("本机未保存有效凭据")
    const host = panel.host
    panel.destroy()
    expect(document.body.contains(host)).toBe(false)
  })
})
