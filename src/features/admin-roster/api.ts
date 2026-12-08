/**
 * 后台名单导入的传输层（W2-18 / 08 §2.4）。
 *
 * - 上传：POST /api/roster-imports（multipart，kind + file）→ 201 返回批次（PREVIEWED + diff 快照）
 * - 提交：PATCH /api/roster-imports/{id} 带 status=COMMITTED（CAS；并发/状态不符 409）
 * - 批次列表/详情/模板下载（xlsx，RFC 6266 附件名）
 */
import { client, currentCsrfToken, problemOf } from "@/shared/api/client"
import { toProblem, type Problem } from "@/shared/api/problem"
import type { components, operations } from "@/api/gen/types"
import { filenameFromContentDisposition, saveBlob } from "@/shared/utils/download"

export type RosterImport = components["schemas"]["RosterImport"]
export type RosterImportsPage = components["schemas"]["RosterImportsPage"]
export type RosterBatchKind = components["schemas"]["RosterBatchKind"]
export type RosterQuery = NonNullable<operations["getRosterImports"]["parameters"]["query"]>

export interface ApiResult<T> {
  data: T | null
  problem: Problem | null
}

const ok = <T>(data: T): ApiResult<T> => ({ data, problem: null })
const fail = <T>(problem: Problem): ApiResult<T> => ({ data: null, problem })

/** 批次列表（kind/status 过滤 + 游标分页） */
export const listRosterImports = async (
  query: RosterQuery,
): Promise<ApiResult<RosterImportsPage>> => {
  const { data, response } = await client.GET("/api/roster-imports", { params: { query } })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 上传名单（multipart；前端已做大小/扩展名校验，后端再做行数与内容校验） */
export const uploadRoster = async (
  kind: RosterBatchKind,
  file: File,
): Promise<ApiResult<RosterImport>> => {
  const form = new FormData()
  form.append("kind", kind)
  form.append("file", file)
  const { data, response } = await client.POST("/api/roster-imports", {
    // openapi-fetch 对 FormData 原样透传（不设 Content-Type，浏览器自动带 boundary）
    body: form as unknown as components["schemas"]["RosterImportCreateRequest"],
    bodySerializer: () => form,
    params: { header: { "X-CSRF-Token": currentCsrfToken() } },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 批次详情（含 diff 快照；diff=null 表示需重新上传） */
export const getRosterImport = async (id: string): Promise<ApiResult<RosterImport>> => {
  const { data, response } = await client.GET("/api/roster-imports/{id}", {
    params: { path: { id } },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 提交（CAS：只允许 PREVIEWED → COMMITTED；冲突/重复 409） */
export const commitRosterImport = async (id: string): Promise<ApiResult<RosterImport>> => {
  const { data, response } = await client.PATCH("/api/roster-imports/{id}", {
    params: { path: { id }, header: { "X-CSRF-Token": currentCsrfToken() } },
    body: { status: "COMMITTED" },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/**
 * 下载名单模板（xlsx）。
 * 返回 true 表示已触发下载；false 表示当前环境不支持（测试/happy-dom）。
 */
export const downloadRosterTemplate = async (kind: RosterBatchKind): Promise<ApiResult<true>> => {
  const { data, response } = await client.GET("/api/roster-templates", {
    params: { query: { kind } },
    parseAs: "blob",
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  const filename = filenameFromContentDisposition(
    response.headers.get("content-disposition"),
    "roster-" + kind.toLowerCase() + ".xlsx",
  )
  saveBlob(data as unknown as Blob, filename)
  return ok(true)
}
