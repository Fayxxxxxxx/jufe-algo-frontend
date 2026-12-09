/**
 * features/admin-ops 的传输层：操作日志（审计只读）+ 系统配置（敏感键值）。
 *
 * 契约（private.yaml / 生成类型，W5 ADM/OPS）：
 * - GET /api/operation-logs：actor_id / action / target_type / target_id / from / to + 游标；
 *   仅 ADMIN（其它角色 403）；detail 已是后端脱敏后的对象，原样展示、不二次加工；
 * - GET /api/system-configs：只返回 key / updated_at / updated_by，**不回显 value**；
 * - GET /api/system-configs/{key}：单键读取（含 value；不存在 404）；
 * - PATCH /api/system-configs/{key}：upsert（整值替换）；value 必须是 JSON 对象，
 *   已知键做结构校验（register.invite_code.teacher 需 {salt,hash}），失败 422。
 *
 * 本文件只做「调用生成客户端 + 归一成 {data, problem}」；不写展示文案、不解析 JSON 语义。
 */
import { client, currentCsrfToken, fetchHealthz, problemOf } from "@/shared/api/client"
import { toProblem, type Problem } from "@/shared/api/problem"
import type { components, operations } from "@/api/gen/types"

export type OperationLog = components["schemas"]["OperationLog"]
export type OperationLogsPage = components["schemas"]["OperationLogsPage"]
export type OperationLogsQuery = NonNullable<operations["getOperationLogs"]["parameters"]["query"]>
export type SystemConfigKey = components["schemas"]["SystemConfigKey"]
export type SystemConfigKeyList = components["schemas"]["SystemConfigKeysResponse"]
export type SystemConfig = components["schemas"]["SystemConfig"]
export type SystemConfigWriteResult = components["schemas"]["SystemConfigWriteResult"]

export interface ApiResult<T> {
  data: T | null
  problem: Problem | null
}

const ok = <T>(data: T): ApiResult<T> => ({ data, problem: null })
const fail = <T>(problem: Problem): ApiResult<T> => ({ data: null, problem })

/** 操作日志页（keyset 游标；不返回 total，下一页游标从 next 链接原样取用） */
export const listOperationLogs = async (
  query: OperationLogsQuery,
): Promise<ApiResult<OperationLogsPage>> => {
  const { data, response } = await client.GET("/api/operation-logs", { params: { query } })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 配置键摘要列表（一次性返回、不分页；响应里没有 value） */
export const listSystemConfigs = async (): Promise<ApiResult<SystemConfigKeyList>> => {
  const { data, response } = await client.GET("/api/system-configs")
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 单键读取（含 value；键不存在 404，403 时后端不暴露键存在性） */
export const getSystemConfig = async (key: string): Promise<ApiResult<SystemConfig>> => {
  const { data, response } = await client.GET("/api/system-configs/{key}", {
    params: { path: { key } },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** upsert 写入（整值替换，不合并）；CSRF 双提交；已知键结构非法 → 422 */
export const patchSystemConfig = async (
  key: string,
  value: Record<string, unknown>,
): Promise<ApiResult<SystemConfigWriteResult>> => {
  const { data, response } = await client.PATCH("/api/system-configs/{key}", {
    params: { path: { key }, header: { "X-CSRF-Token": currentCsrfToken() } },
    body: { value },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}
/** A11 探活结果（/healthz 非契约端点；json=null 表示没拿到后端 JSON，例如被 SPA 兜底） */
export interface OpsHealth {
  ok: boolean
  status: number
  /** 后端 /healthz 的 JSON（DB/迁移/队列三态）；解析失败为 null */
  json: Record<string, unknown> | null
}

/** 读 /healthz：ok 只在「HTTP 2xx 且能解析出 JSON 对象」时为 true */
export const fetchOpsHealth = async (): Promise<OpsHealth> => {
  const result = await fetchHealthz()
  const json =
    typeof result.json === "object" && result.json !== null
      ? (result.json as Record<string, unknown>)
      : null
  return { ok: result.ok && json !== null, status: result.status, json }
}
