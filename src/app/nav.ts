/**
 * 壳（App.vue）导航展示辅助：纯函数，便于单测。
 *
 * 未读徽标口径：0 不显示；1..99 显示原值；超过 99 显示 "99+"（避免侧栏被三位数撑开）。
 */
export const formatUnreadBadge = (count: number): string => {
  const normalized = Number.isFinite(count) ? Math.trunc(count) : 0
  if (normalized <= 0) return ""
  return normalized > 99 ? "99+" : String(normalized)
}
