/**
 * 同步失败原因的人话口径：机器码转中文、去掉 HTTP 码与轮询/自动重试等机制说明。
 */
import { describe, expect, it } from "vitest"
import { syncFailureText } from "../constants"

describe("同步失败原因（人话）", () => {
  it("插件同步/作业的机器码转成中文", () => {
    expect(syncFailureText("page_limit")).toContain("页数超过上限")
    expect(syncFailureText("record_limit")).toContain("记录数超过上限")
    expect(syncFailureText("expired")).toContain("超时")
    expect(syncFailureText("EXPIRED")).toContain("超时")
    expect(syncFailureText("FETCH_RATE_LIMITED")).toContain("限流")
  })

  it("去掉 HTTP 码，保留可读的失败原因", () => {
    const text = syncFailureText("平台返回 HTTP 502，请稍后重试。")
    expect(text).toBe("请稍后重试。")
    expect(text).not.toContain("HTTP")
    expect(text).not.toContain("502")
  })

  it("去掉「自动重试 / 轮询 / 页面不可见」这类机制说明", () => {
    const text = syncFailureText("平台返回人机验证，已停止自动重试。")
    expect(text).toContain("人机验证")
    expect(text).not.toContain("自动重试")
    expect(syncFailureText("轮询失败")).toBe("同步失败，请稍后重试。")
  })

  it("空值与无有效内容给空串或兜底人话", () => {
    expect(syncFailureText(null)).toBe("")
    expect(syncFailureText("   ")).toBe("")
    expect(syncFailureText("HTTP 500")).toBe("同步失败，请稍后重试。")
  })
})
