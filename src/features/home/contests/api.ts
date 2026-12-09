/**
 * 首页「近期比赛」取数（OJD）：本人参赛记录，后端按 start_at 倒序 keyset 分页。
 * 只取前 3 条，不在前端重排。
 */
import { fetchContests, type ApiResult, type Contest } from "@/features/contest"

export const RECENT_CONTEST_LIMIT = 3

export const fetchRecentContests = async (
  limit = RECENT_CONTEST_LIMIT,
): Promise<ApiResult<Contest[]>> => {
  const result = await fetchContests({ limit })
  if (result.problem) return { data: null, problem: result.problem }
  // 契约 limit 已生效；再截一次保证「最多 3 场」在 UI 侧也成立
  return { data: (result.data?.items ?? []).slice(0, limit), problem: null }
}
