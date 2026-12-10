/**
 * 后台名单导入的传输层：上传即导入（multipart）+ 导入日志列表 + 模板下载。
 *
 * - 导入：POST /api/roster-imports（multipart kind + source + file）→ 201 返回 RosterImport（计数）；
 *   解析/行校验失败返回 422，同时后端留一条 FAILED 日志，失败响应本身不带日志 id。
 * - 日志：GET /api/roster-imports（游标分页 + kind/status 过滤）。
 * - 模板：GET /api/roster-templates?kind=（xlsx，RFC 6266 附件名）。
 */
import { client, currentCsrfToken, problemOf } from "@/shared/api/client"
import { toProblem, type Problem } from "@/shared/api/problem"
import type { components, operations } from "@/api/gen/types"
import { filenameFromContentDisposition, saveBlob } from "@/shared/utils/download"

export type RosterImport = components["schemas"]["RosterImport"]
export type RosterImportsPage = components["schemas"]["RosterImportsPage"]
export type RosterKind = components["schemas"]["RosterKind"]
export type RosterSource = components["schemas"]["RosterSource"]
export type RosterQuery = NonNullable<operations["getRosterImports"]["parameters"]["query"]>

export interface ApiResult<T> {
  data: T | null
  problem: Problem | null
}

const ok = <T>(data: T): ApiResult<T> => ({ data, problem: null })
const fail = <T>(problem: Problem): ApiResult<T> => ({ data: null, problem })

/** 导入日志列表（kind/status 过滤 + 游标分页） */
export const listRosterImports = async (
  query: RosterQuery,
): Promise<ApiResult<RosterImportsPage>> => {
  const { data, response } = await client.GET("/api/roster-imports", { params: { query } })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/**
 * 导入名单（上传即写入）。
 * 前端只做大小与扩展名早校验；行数、表头、重复学号由后端整份校验（422 含文件名+行号）。
 */
export const uploadRoster = async (
  kind: RosterKind,
  source: RosterSource,
  file: File,
): Promise<ApiResult<RosterImport>> => {
  const form = new FormData()
  form.append("kind", kind)
  form.append("source", source)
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

/**
 * 下载名单模板（xlsx）。
 * 返回 true 表示已触发下载；false 表示当前环境不支持（测试/happy-dom）。
 */
export const downloadRosterTemplate = async (kind: RosterKind): Promise<ApiResult<true>> => {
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
