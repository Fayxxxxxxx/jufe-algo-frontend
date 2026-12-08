/**
 * 排行榜传输层（W3e-04 / 08 §1.2）。
 *
 * 契约：GET /api/rankings?scope=GLOBAL|CLASS|TEAM&scope_id&period=CAREER|WEEK&limit&cursor
 * - **keyset 游标分页**（不是 offset）；非法游标 → 400 INVALID_ARGUMENT，要给人话 + 重试；
 * - scope=CLASS/TEAM 必须给 scope_id，GLOBAL 不许给（否则 400）。
 */
import { client, problemOf } from "@/shared/api/client"
import { toProblem, type Problem } from "@/shared/api/problem"
import type { components, operations } from "@/api/gen/types"

export type RankingsPage = components["schemas"]["RankingsPage"]
export type RankingRow = components["schemas"]["RankingRow"]
export type RankingScope = components["schemas"]["RankingScope"]
export type RankingPeriod = components["schemas"]["RankingPeriod"]
export type RankingsQuery = NonNullable<operations["getRankings"]["parameters"]["query"]>

export interface ApiResult<T> {
  data: T | null
  problem: Problem | null
}

const ok = <T>(data: T): ApiResult<T> => ({ data, problem: null })
const fail = <T>(problem: Problem): ApiResult<T> => ({ data: null, problem })

export const fetchRankings = async (query: RankingsQuery): Promise<ApiResult<RankingsPage>> => {
  const { data, response } = await client.GET("/api/rankings", { params: { query } })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}
