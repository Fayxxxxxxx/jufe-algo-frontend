/**
 * features/stats 公共出口（pages 只允许 import 本文件）。
 * 纯展示组件留在本域；无域逻辑的热力图/日期/verdict 纯函数在 shared/utils。
 */
export { default as HeatmapCard } from "./components/HeatmapCard.vue"
export { default as PlatformRows } from "./components/PlatformRows.vue"
export { default as StatsSummaryCard } from "./components/StatsSummaryCard.vue"
export { default as PlatformStatsCard } from "./components/PlatformStatsCard.vue"
export { default as StatsHeatmapCard } from "./components/StatsHeatmapCard.vue"
export { useUserStats, defaultHeatmapRange } from "./useUserStats"
export {
  fetchUserStatistics,
  fetchUserHeatmap,
  fetchUserPlatformStats,
  fetchClassStatistics,
  fetchClassBrief,
  type UserStatistics,
  type StatsPeriod,
  type StatisticsAvailability,
  type Heatmap,
  type HeatmapMode,
  type PlatformStatistics,
  type PlatformStatisticsList,
  type ClassStatistics,
  type ClassMemberRow,
  type DailyActivityPoint,
  type ClassTeamSummary,
  type ApiResult,
} from "./api"
export {
  UNAVAILABLE_TEXT,
  AGGREGATE_ONLY_TEXT,
  nullableCountText,
  platformSubmitText,
  platformAcText,
  isAggregateOnly,
  availabilityNote,
  heatmapAcUnavailable,
  excludedPlatformLabels,
} from "./availability"
