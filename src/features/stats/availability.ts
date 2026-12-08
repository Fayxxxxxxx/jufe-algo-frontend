/**
 * 统计可用性（availability）与 null 语义 —— W3e 最容易被顺手写坏的地方。
 *
 * 契约事实（08 §2.10「力扣例外」）：
 * - 力扣只有**生涯汇总**：没有提交流水，也没有每日 AC 明细；
 * - 因此后端对这些维度返回 **null + availability 标记**，而**不是 0**；
 * - UI 必须显示「仅汇总」/「—」，**绝不能把 null 兜底成 0**（0 意味着"真的没有做题"，
 *   与"该平台不提供这类数据"是两件事）。
 *
 * 本文件是这条语义的唯一真相源；页面/组件只调用这里，不自己写 Number(x ?? 0)。
 */
import type { PlatformStatistics, StatisticsAvailability } from "./api"

/** 展示占位：不可用/未知一律用「—」，不是 0 */
export const UNAVAILABLE_TEXT = "—"
/** 无提交流水时的显式文案 */
export const AGGREGATE_ONLY_TEXT = "仅汇总"

/** 可空计数 → 展示文本；null/undefined 一律「—」（绝不 0） */
export const nullableCountText = (value: number | null | undefined): string => {
  if (value === null || value === undefined) return UNAVAILABLE_TEXT
  const num = Number(value)
  return Number.isFinite(num) ? String(num) : UNAVAILABLE_TEXT
}

/**
 * 平台行的「提交数」文案：
 * - 该平台无提交流水（力扣）→「仅汇总」
 * - 数值缺失 →「—」
 * - 否则数字
 */
export const platformSubmitText = (
  stat: Pick<PlatformStatistics, "total_submits" | "submit_history_available"> | null | undefined,
): string => {
  if (!stat) return UNAVAILABLE_TEXT
  if (stat.submit_history_available === false) return AGGREGATE_ONLY_TEXT
  return nullableCountText(stat.total_submits)
}

/** 平台行的「AC」文案：力扣的生涯 AC 来自汇总表，是可用的；缺失才「—」 */
export const platformAcText = (
  stat: Pick<PlatformStatistics, "total_ac"> | null | undefined,
): string => nullableCountText(stat?.total_ac)

/** 该平台是否只有汇总（无流水或无日明细） */
export const isAggregateOnly = (
  stat:
    Pick<PlatformStatistics, "submit_history_available" | "daily_ac_available"> | null | undefined,
): boolean => stat?.submit_history_available === false || stat?.daily_ac_available === false

/** 哪些平台被排除在时间窗/日聚合之外（availability.excluded_platforms） */
export const excludedPlatformLabels = (
  availability: StatisticsAvailability | null | undefined,
  labelOf: (platform: string) => string,
): string[] => (availability?.excluded_platforms ?? []).map((platform) => labelOf(platform))

/**
 * 时间窗/日聚合的口径说明（08：UI 必须给「力扣仅生涯汇总，时间窗不含力扣」的说明）。
 * 没有任何排除时返回空串（不硬塞提示）。
 */
export const availabilityNote = (
  availability: StatisticsAvailability | null | undefined,
  labelOf: (platform: string) => string,
): string => {
  const labels = excludedPlatformLabels(availability, labelOf)
  if (!labels.length) return ""
  return labels.join("、") + "仅生涯汇总，时间窗与每日明细不含这些平台。"
}

/**
 * 热力图 AC 模式的可用性：
 * day.ac 为 null 表示 AC 明细不可得（力扣采样），此时必须显示「仅汇总」而不是 0。
 */
export const heatmapAcUnavailable = (
  availability: StatisticsAvailability | null | undefined,
): boolean => availability?.ac_detail_available === false
