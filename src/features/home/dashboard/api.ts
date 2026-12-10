/**
 * 首页仪表盘取数（OJD）。
 *
 * 契约（private.yaml #/components/schemas/UserStatistics）提供：
 * - career_ac：生涯 AC，与 period 无关；
 * - period_ac：请求周期内的 AC，TODAY / WEEK 由后端按 Asia/Shanghai 算好；
 * - period_submits：周期内提交数；
 * - period_ac_rate：周期 AC 率（后端算好的 ratio；分母 0 时为 null）。
 *
 * 数字全部由 OJD 计算，前端不二次计算；单个字段缺失返回 null（不伪造 0）。
 * 没有「较上周」字段，环比不做。
 */
import {
  fetchUserStatistics,
  type ApiResult,
  type Platform,
  type UserStatistics,
} from "@/features/stats"

export interface DashboardMetrics {
  /** 今日 AC（GET /api/users/{id}/statistics?period=TODAY 的 period_ac） */
  todayAc: number | null
  /** 本周 AC（GET /api/users/{id}/statistics?period=WEEK 的 period_ac） */
  weekAc: number | null
  /** 生涯 AC（career_ac） */
  careerAc: number | null
  /** 本周提交：GET .../statistics?period=WEEK 的 period_submits（复用同一次请求，不额外发请求） */
  weekSubmits: number | null
  /** 本周 AC 率：WEEK 响应的 period_ac_rate（后端 ratio；0 分母为 null） */
  weekAcRate: number | null
  /** 时间窗 AC 排除的平台（力扣没有提交流水/日明细），用于显式说明 */
  excludedPlatforms: Platform[]
}

const countOf = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null

const excludedOf = (today: UserStatistics | null, week: UserStatistics | null): Platform[] => {
  const merged = new Set<Platform>()
  for (const statistics of [today, week]) {
    for (const platform of statistics?.availability?.excluded_platforms ?? []) {
      merged.add(platform)
    }
  }
  return [...merged]
}

/** 仪表盘所需数据：两次后端统计（TODAY / WEEK），不做任何前端口径计算。 */
export const fetchDashboardMetrics = async (
  userId: string,
): Promise<ApiResult<DashboardMetrics>> => {
  const [today, week] = await Promise.all([
    fetchUserStatistics(userId, "TODAY"),
    fetchUserStatistics(userId, "WEEK"),
  ])
  const problem = today.problem ?? week.problem
  if (problem) return { data: null, problem }
  return {
    data: {
      todayAc: countOf(today.data?.period_ac),
      weekAc: countOf(week.data?.period_ac),
      careerAc: countOf(today.data?.career_ac ?? week.data?.career_ac),
      weekSubmits: countOf(week.data?.period_submits),
      weekAcRate: countOf(week.data?.period_ac_rate),
      excludedPlatforms: excludedOf(today.data, week.data),
    },
    problem: null,
  }
}
