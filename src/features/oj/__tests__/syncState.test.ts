/**
 * W3e-02：同步轮询（数据来自 OJI sync-state）——必须能停、隐藏暂停、失败给人话。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { useSyncState } from "../useSyncState"
import { SYNC_STATE_FAILED, SYNC_STATE_RUNNING, problemResponse } from "@/test/msw/handlers"

const setVisibility = (state: "visible" | "hidden"): void => {
  Object.defineProperty(document, "visibilityState", { value: state, configurable: true })
  document.dispatchEvent(new Event("visibilitychange"))
}

describe("同步状态轮询（W3e-02）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("进行中会继续轮询，进入终态（FAILED）后自动停止", async () => {
    vi.useFakeTimers()
    let calls = 0
    server.use(
      http.get("/api/oj-accounts/:id/sync-state", () => {
        calls += 1
        // 第一次 RUNNING，之后 FAILED
        return HttpResponse.json(calls === 1 ? SYNC_STATE_RUNNING : SYNC_STATE_FAILED)
      }),
    )
    const polling = useSyncState({ intervalMs: 1000 })
    await polling.start("acc-1")
    expect(calls).toBe(1)
    expect(polling.polling.value).toBe(true)

    await vi.advanceTimersByTimeAsync(1100)
    expect(calls).toBe(2)
    // FAILED 是终态 → 自动停
    expect(polling.polling.value).toBe(false)

    await vi.advanceTimersByTimeAsync(5000)
    expect(calls).toBe(2)
  })

  it("手动 stop 后不再请求", async () => {
    vi.useFakeTimers()
    let calls = 0
    server.use(
      http.get("/api/oj-accounts/:id/sync-state", () => {
        calls += 1
        return HttpResponse.json(SYNC_STATE_RUNNING)
      }),
    )
    const polling = useSyncState({ intervalMs: 1000 })
    await polling.start("acc-1")
    polling.stop()
    const before = calls
    await vi.advanceTimersByTimeAsync(5000)
    expect(calls).toBe(before)
    expect(polling.polling.value).toBe(false)
  })

  it("页面隐藏时暂停，回到前台继续", async () => {
    vi.useFakeTimers()
    let calls = 0
    server.use(
      http.get("/api/oj-accounts/:id/sync-state", () => {
        calls += 1
        return HttpResponse.json(SYNC_STATE_RUNNING)
      }),
    )
    const polling = useSyncState({ intervalMs: 1000 })
    await polling.start("acc-1")
    const afterStart = calls

    setVisibility("hidden")
    await vi.advanceTimersByTimeAsync(3000)
    expect(calls).toBe(afterStart)
    expect(polling.pausedByHidden.value).toBe(true)

    setVisibility("visible")
    await vi.advanceTimersByTimeAsync(1100)
    expect(calls).toBeGreaterThan(afterStart)
  })

  it("失败给人话：problem.detail 优先，并停止轮询", async () => {
    server.use(
      http.get("/api/oj-accounts/:id/sync-state", () =>
        problemResponse(403, "FORBIDDEN", "无权查看该账号的同步状态。"),
      ),
    )
    const polling = useSyncState()
    await polling.start("acc-1")
    expect(polling.errorText.value).toBe("无权查看该账号的同步状态。")
    expect(polling.polling.value).toBe(false)
  })

  it("超过最大次数兜底停止（防后端异常时无限轮询）", async () => {
    vi.useFakeTimers()
    let calls = 0
    server.use(
      http.get("/api/oj-accounts/:id/sync-state", () => {
        calls += 1
        return HttpResponse.json(SYNC_STATE_RUNNING)
      }),
    )
    const polling = useSyncState({ intervalMs: 100, maxAttempts: 3 })
    await polling.start("acc-1")
    await vi.advanceTimersByTimeAsync(1000)
    expect(calls).toBeLessThanOrEqual(3)
    expect(polling.polling.value).toBe(false)
  })
})
