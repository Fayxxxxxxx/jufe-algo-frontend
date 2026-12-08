/**
 * W5-10：内容域展示口径（时间一律 Asia/Shanghai、预览截断）。
 */
import { describe, expect, it } from "vitest"
import { formatConversationTime, formatDateTime, formatShortDateTime, previewText } from "../format"

describe("内容域时间格式（Asia/Shanghai）", () => {
  it("UTC / 带偏移的 ISO 都换算成北京时间", () => {
    expect(formatDateTime("2026-12-08T02:00:00Z")).toBe("2026-12-08 10:00")
    expect(formatDateTime("2026-12-08T16:30:00+08:00")).toBe("2026-12-08 16:30")
    expect(formatShortDateTime("2026-12-08T02:00:00Z")).toBe("12-08 10:00")
  })

  it("缺失 / 非法时间显示「—」，不渲染 0 或空串", () => {
    expect(formatDateTime(null)).toBe("—")
    expect(formatDateTime("")).toBe("—")
    expect(formatDateTime("not-a-date")).toBe("—")
    expect(formatShortDateTime(undefined)).toBe("—")
  })

  it("会话列表相对口径：今天只给时间、今年给月日、跨年给年月日", () => {
    const now = new Date("2026-12-09T02:00:00Z") // 北京时间 12-09 10:00
    expect(formatConversationTime("2026-12-09T01:30:00Z", now)).toBe("09:30")
    expect(formatConversationTime("2026-12-08T02:00:00Z", now)).toBe("12-08 10:00")
    expect(formatConversationTime("2025-01-02T02:00:00Z", now)).toBe("2025-01-02")
  })
})

describe("预览文本", () => {
  it("折叠空白、截断并去空", () => {
    expect(previewText("第一行\n  第二行")).toBe("第一行 第二行")
    expect(previewText("x".repeat(100), 10)).toBe("xxxxxxxxxx…")
    expect(previewText(null)).toBe("")
    expect(previewText("   ")).toBe("")
  })
})
