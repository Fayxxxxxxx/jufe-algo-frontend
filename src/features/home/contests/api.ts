/**
 * 首页「平台最近比赛」取数：平台赛历（GET /api/contest-calendar）。
 * 只取即将开始的（from=now），后端按 start_at 升序返回；最多 3 场，不在前端重排。
 */
import { fetchContestCalendar, type ApiResult, type CalendarEntry } from "@/features/contest"

export const RECENT_CONTEST_LIMIT = 3

export const fetchRecentContests = async (
  limit = RECENT_CONTEST_LIMIT,
): Promise<ApiResult<CalendarEntry[]>> => {
  const result = await fetchContestCalendar({ from: new Date().toISOString(), limit })
  if (result.problem) return { data: null, problem: result.problem }
  // 契约 limit 已生效；再截一次保证「最多 3 场」在 UI 侧也成立
  return { data: (result.data?.items ?? []).slice(0, limit), problem: null }
}
