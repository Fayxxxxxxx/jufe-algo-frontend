/**
 * 力扣「无流水」语义锁定（W3e 最关键的一条断言）。
 *
 * 契约：力扣只有生涯汇总，没有提交流水/每日明细 → 后端返回
 * submit_history_available=false 且 **total_submits/ac_submits 为 null**。
 * 前端必须显示「仅汇总」/「—」，**绝不能把 null 兜底成 0**。
 */
import { describe, expect, it } from "vitest"
import {
  AGGREGATE_ONLY_TEXT,
  UNAVAILABLE_TEXT,
  availabilityNote,
  excludedPlatformLabels,
  heatmapAcUnavailable,
  isAggregateOnly,
  nullableCountText,
  platformAcText,
  platformSubmitText,
} from "../availability"
import { PLATFORM_STATS, USER_STATISTICS, HEATMAP } from "@/test/msw/handlers"

const byPlatform = (platform: string) =>
  PLATFORM_STATS.items.find((item) => item.platform === platform)!

describe("力扣「无流水」→「仅汇总」（不能渲染成 0）", () => {
  it("力扣行：提交数显示「仅汇总」而不是 0", () => {
    const leetcode = byPlatform("LEETCODE")
    expect(leetcode.submit_history_available).toBe(false)
    expect(leetcode.total_submits).toBeNull()

    const text = platformSubmitText(leetcode)
    expect(text).toBe(AGGREGATE_ONLY_TEXT)
    expect(text).not.toBe("0")
    expect(text).not.toBe(UNAVAILABLE_TEXT)
  })

  it("力扣行：生涯 AC 来自汇总表，仍应显示真实数字（不是 0/—）", () => {
    expect(platformAcText(byPlatform("LEETCODE"))).toBe("120")
  })

  it("凡 null 一律「—」，绝不出现 0", () => {
    expect(nullableCountText(null)).toBe(UNAVAILABLE_TEXT)
    expect(nullableCountText(undefined)).toBe(UNAVAILABLE_TEXT)
    expect(nullableCountText(null)).not.toBe("0")
    // 真实的 0 仍然显示 0（区分「没有做题」与「不提供数据」）
    expect(nullableCountText(0)).toBe("0")
    // 洛谷未同步：AC 与提交都缺失 → 「—」
    expect(platformAcText(byPlatform("LUOGU"))).toBe(UNAVAILABLE_TEXT)
    expect(platformSubmitText(byPlatform("LUOGU"))).toBe(AGGREGATE_ONLY_TEXT)
  })

  it("未绑定平台一律「—」，不用 0 或「仅汇总」冒充", () => {
    const unboundLeetcode = {
      ...byPlatform("LEETCODE"),
      bound: false,
      total_ac: null,
      total_submits: null,
    }
    expect(platformSubmitText(unboundLeetcode)).toBe(UNAVAILABLE_TEXT)
    expect(platformAcText(unboundLeetcode)).toBe(UNAVAILABLE_TEXT)

    const unboundCf = { ...byPlatform("CODEFORCES"), bound: false, total_submits: null }
    expect(platformSubmitText(unboundCf)).toBe(UNAVAILABLE_TEXT)
  })

  it("CF 行有流水时正常显示数字", () => {
    const cf = byPlatform("CODEFORCES")
    expect(platformSubmitText(cf)).toBe("900")
    expect(platformAcText(cf)).toBe("300")
    expect(isAggregateOnly(cf)).toBe(false)
    expect(isAggregateOnly(byPlatform("LEETCODE"))).toBe(true)
  })

  it("统计汇总：排除平台必须给出「仅生涯汇总」说明", () => {
    const labelOf = (key: string) => (key === "LEETCODE" ? "力扣" : key)
    expect(excludedPlatformLabels(USER_STATISTICS.availability, labelOf)).toEqual(["力扣"])

    const note = availabilityNote(USER_STATISTICS.availability, labelOf)
    expect(note).toContain("力扣")
    expect(note).toContain("仅生涯汇总")
    expect(note).toContain("今日/本周与每日明细不含")

    // 没有排除平台时不硬塞提示
    expect(
      availabilityNote({ ...USER_STATISTICS.availability, excluded_platforms: [] }, labelOf),
    ).toBe("")
    expect(availabilityNote(null, labelOf)).toBe("")
  })

  it("热力图：ac_detail_available=false 时标记「仅汇总」；日 ac=null 不当 0", () => {
    expect(heatmapAcUnavailable(HEATMAP.availability)).toBe(true)
    expect(HEATMAP.totals.ac).toBeNull()
    expect(HEATMAP.days.every((day) => day.ac === null)).toBe(true)
    expect(heatmapAcUnavailable({ ...HEATMAP.availability, ac_detail_available: true })).toBe(false)
  })
})
