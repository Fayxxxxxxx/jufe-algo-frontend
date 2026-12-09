/**
 * 首页「我的提交」取数（OJD）：最近 5 条。
 *
 * 后端 GET /api/submissions 固定 (submitted_at, id) DESC；这里只传 limit，
 * 不在前端重排。力扣没有提交流水，availability 原样带出给卡片显式说明。
 */
import {
  fetchSubmissions,
  type ApiResult,
  type Submission,
  type SubmissionAvailability,
} from "@/features/stats"

export const RECENT_SUBMISSION_LIMIT = 5

export interface RecentSubmissions {
  items: Submission[]
  availability: SubmissionAvailability | null
}

export const fetchRecentSubmissions = async (
  limit = RECENT_SUBMISSION_LIMIT,
): Promise<ApiResult<RecentSubmissions>> => {
  const result = await fetchSubmissions({ limit })
  if (result.problem) return { data: null, problem: result.problem }
  return {
    data: {
      items: (result.data?.items ?? []).slice(0, limit),
      availability: result.data?.availability ?? null,
    },
    problem: null,
  }
}
