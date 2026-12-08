/**
 * features/oj 的传输层：OJ 绑定（OJI）+ 插件授权（OJI）。
 *
 * 契约（private.yaml / 生成类型）：
 * - GET/POST /api/oj-accounts、PATCH/DELETE /api/oj-accounts/{id}
 * - GET /api/oj-accounts/{id}/sync-state  ← **同步进度唯一来源（OJI），不是 OJD 统计**
 * - GET/POST /api/plugin-authorizations、DELETE /api/plugin-authorizations/{id}
 *
 * 本文件只做「调用生成客户端 + 归一成 {data, problem}」，不写展示文案。
 */
import { client, currentCsrfToken, problemOf } from "@/shared/api/client"
import { toProblem, type Problem } from "@/shared/api/problem"
import type { components, operations } from "@/api/gen/types"

export type OJAccount = components["schemas"]["OJAccount"]
export type OJAccountList = components["schemas"]["OJAccountList"]
export type OJAccountCreateRequest = components["schemas"]["OJAccountCreateRequest"]
export type OJAccountPatchRequest = components["schemas"]["OJAccountPatchRequest"]
export type SyncState = components["schemas"]["SyncState"]
export type Platform = components["schemas"]["Platform"]
export type SyncStatus = components["schemas"]["SyncStatus"]
export type SyncMode = components["schemas"]["SyncMode"]
export type PluginAuthorization = components["schemas"]["PluginAuthorization"]
export type PluginAuthorizationGrant = components["schemas"]["PluginAuthorizationGrant"]
export type PluginAuthorizationsResponse = components["schemas"]["PluginAuthorizationsResponse"]
export type PluginPlatform = components["schemas"]["PluginPlatform"]
export type SyncJob = components["schemas"]["SyncJob"]
export type SyncJobsPage = components["schemas"]["SyncJobsPage"]
export type SyncJobStatus = components["schemas"]["SyncJobStatus"]
export type SyncJobKind = components["schemas"]["SyncJobKind"]
export type SyncJobCreateRequest = components["schemas"]["SyncJobCreateRequest"]
export type SyncJobsQuery = NonNullable<operations["getSyncJobs"]["parameters"]["query"]>

export interface ApiResult<T> {
  data: T | null
  problem: Problem | null
}

const ok = <T>(data: T): ApiResult<T> => ({ data, problem: null })
const fail = <T>(problem: Problem): ApiResult<T> => ({ data: null, problem })

const csrf = (): { header: { "X-CSRF-Token": string } } => ({
  header: { "X-CSRF-Token": currentCsrfToken() },
})

/** 我的绑定列表（教师恒为空；进度摘要属 OJI） */
export const listOjAccounts = async (): Promise<ApiResult<OJAccountList>> => {
  const { data, response } = await client.GET("/api/oj-accounts")
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 绑定：201 + Location；教师 403；同平台/同用户名冲突 409 */
export const createOjAccount = async (
  body: OJAccountCreateRequest,
): Promise<ApiResult<OJAccount>> => {
  const { data, response } = await client.POST("/api/oj-accounts", { params: csrf(), body })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 换绑：binding_version+1；服务端可抓平台会置 pending_full_sync */
export const updateOjAccount = async (
  id: string,
  body: OJAccountPatchRequest,
): Promise<ApiResult<OJAccount>> => {
  const { data, response } = await client.PATCH("/api/oj-accounts/{id}", {
    params: { path: { id }, ...csrf() },
    body,
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 解绑：204；同事务清同步态与该平台数据 */
export const deleteOjAccount = async (id: string): Promise<ApiResult<true>> => {
  const { data, response } = await client.DELETE("/api/oj-accounts/{id}", {
    params: { path: { id }, ...csrf() },
  })
  const problem = problemOf(response, data)
  if (problem) return fail(problem)
  if (response.status !== 204) return fail(toProblem(data, response.status))
  return ok(true)
}

/** 同步状态（OJI 唯一来源）：轮询用它判断 RUNNING/QUEUED 是否结束 */
export const getOjAccountSyncState = async (id: string): Promise<ApiResult<SyncState>> => {
  const { data, response } = await client.GET("/api/oj-accounts/{id}/sync-state", {
    params: { path: { id } },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 我的插件授权列表（响应不含任何凭据） */
export const listPluginAuthorizations = async (): Promise<
  ApiResult<PluginAuthorizationsResponse>
> => {
  const { data, response } = await client.GET("/api/plugin-authorizations")
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/**
 * 创建插件授权：返回 authorization_url + claim_code。
 * **claim_code 仅本次返回**（契约明示），页面不得写入日志/存储/URL。
 * 教师 403；同平台已有 ACTIVE 授权 409；限流 429。
 */
export const createPluginAuthorization = async (
  platform: PluginPlatform,
  codeChallenge: string,
): Promise<ApiResult<PluginAuthorizationGrant>> => {
  const { data, response } = await client.POST("/api/plugin-authorizations", {
    params: csrf(),
    body: { platform, code_challenge: codeChallenge },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 撤销授权：204（幂等，已撤销仍 204） */
export const revokePluginAuthorization = async (id: string): Promise<ApiResult<true>> => {
  const { data, response } = await client.DELETE("/api/plugin-authorizations/{id}", {
    params: { path: { id }, ...csrf() },
  })
  const problem = problemOf(response, data)
  if (problem) return fail(problem)
  if (response.status !== 204) return fail(toProblem(data, response.status))
  return ok(true)
}

/** 同步作业列表（管理员可看任意用户；keyset 游标） */
export const listSyncJobs = async (query: SyncJobsQuery): Promise<ApiResult<SyncJobsPage>> => {
  const { data, response } = await client.GET("/api/sync-jobs", { params: { query } })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 作业详情（轮询）：终态含 error_code/error_message */
export const getSyncJob = async (id: string): Promise<ApiResult<SyncJob>> => {
  const { data, response } = await client.GET("/api/sync-jobs/{id}", { params: { path: { id } } })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/**
 * 触发同步作业：202 + Location + Retry-After。
 * 返回 retryAfter（秒，取自响应头，缺省 5），用于轮询间隔；409 = 已有同 (user,platform,kind) 活跃作业。
 */
export const createSyncJob = async (
  body: SyncJobCreateRequest,
): Promise<ApiResult<SyncJob> & { retryAfter: number }> => {
  const { data, response } = await client.POST("/api/sync-jobs", { params: csrf(), body })
  const retryAfterHeader = Number(response.headers.get("retry-after"))
  const retryAfter =
    Number.isFinite(retryAfterHeader) && retryAfterHeader > 0 ? retryAfterHeader : 5
  const problem = problemOf(response, data)
  if (problem || !data) return { ...fail(problem ?? toProblem(data, response.status)), retryAfter }
  return { ...ok(data), retryAfter }
}
