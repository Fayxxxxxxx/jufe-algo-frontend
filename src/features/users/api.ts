/**
 * features/users 的传输层适配（W2-17 我的资料）。
 *
 * 契约：private.yaml 的 GET/PATCH /api/users/{id}（本人可读、本人可改 name/email；
 * student_id 是拒改字段，修改会 422）。
 */
import { client, currentCsrfToken, problemOf } from "@/shared/api/client"
import { toProblem, type Problem } from "@/shared/api/problem"
import type { components } from "@/api/gen/types"

export type User = components["schemas"]["User"]
export type UserPatchRequest = components["schemas"]["UserPatchRequest"]

export interface ApiResult<T> {
  data: T | null
  problem: Problem | null
}

const ok = <T>(data: T): ApiResult<T> => ({ data, problem: null })
const fail = <T>(problem: Problem): ApiResult<T> => ({ data: null, problem })

/** 读取用户详情（本人或 staff；student_id 仅本人/staff、email 仅 ADMIN 可见） */
export const fetchUser = async (id: string): Promise<ApiResult<User>> => {
  const { data, response } = await client.GET("/api/users/{id}", { params: { path: { id } } })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 更新本人资料（name/email）；**不要**传 student_id（422 拒改） */
export const updateUser = async (id: string, patch: UserPatchRequest): Promise<ApiResult<User>> => {
  const { data, response } = await client.PATCH("/api/users/{id}", {
    params: { path: { id }, header: { "X-CSRF-Token": currentCsrfToken() } },
    body: patch,
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}
