/**
 * MSW handlers（F02 的最小契约集）：
 * - GET  /api/auth/session → 默认 401 problem（未登录）
 * - POST /api/auth/session → 200 + user + csrf_token
 * - 其余请求默认不拦截（onUnhandledRequest: "error" 会让用例显式声明）
 * 单个用例可用 server.use(...) 覆盖。
 */
import { http, HttpResponse } from "msw"
import type { Problem } from "@/shared/api/problem"

export const PROBLEM_401: Problem = {
  type: "about:blank",
  title: "Unauthenticated",
  status: 401,
  detail: "请先登录。",
  instance: "/api/auth/session",
  code: "UNAUTHENTICATED",
  trace_id: "trace-401",
}

export const SESSION_PAYLOAD = {
  user: {
    id: "01930000-0000-7000-8000-000000000001",
    username: "dev_user",
    name: "开发用户",
    role: "STUDENT",
    student_id: null,
    avatar_url: "",
  },
  csrf_token: "a".repeat(64),
}

/** problem+json 响应构造器（测试用） */
export const problemResponse = (status: number, code: string, detail: string) =>
  HttpResponse.json(
    {
      type: "about:blank",
      title: code,
      status,
      detail,
      code,
      trace_id: "trace-" + status,
    } satisfies Problem,
    {
      status,
      headers: { "content-type": "application/problem+json", "x-request-id": "trace-" + status },
    },
  )

/** 认领成功返回的用户摘要（201，不带 Location —— 08 §2.2 #3） */
export const CLAIMED_USER = {
  id: "01930000-0000-7000-8000-000000000101",
  username: "s20230001",
  name: "张三",
  role: "STUDENT",
  student_id: "2202506853",
  avatar_url: "",
}

/** 教师注册成功返回的用户摘要 */
export const TEACHER_USER = {
  id: "01930000-0000-7000-8000-000000000102",
  username: "t20230001",
  name: "李老师",
  role: "TEACHER",
  student_id: null,
  avatar_url: "",
}

/** GET /api/users/{id} 的详情（含 ORG 学籍投影） */
export const USER_DETAIL = {
  id: "01930000-0000-7000-8000-000000000101",
  username: "s20230001",
  name: "张三",
  role: "STUDENT",
  status: "ACTIVE",
  student_id: "2202506853",
  email: null,
  avatar_url: "",
  admin_class_name: "2202 班",
  elective_class_name: "算法选班",
  created_at: "2026-12-08T10:00:00Z",
}

export const handlers = [
  http.get("/api/auth/session", () =>
    HttpResponse.json(PROBLEM_401, {
      status: 401,
      headers: { "content-type": "application/problem+json", "x-request-id": "trace-401" },
    }),
  ),
  http.post("/api/auth/session", async ({ request }) => {
    const body = (await request.json()) as { username?: string; password?: string }
    if (!body?.username || !body?.password) {
      return HttpResponse.json(
        {
          type: "about:blank",
          title: "Invalid argument",
          status: 400,
          detail: "用户名和密码不能为空。",
          code: "INVALID_ARGUMENT",
          trace_id: "trace-400",
        } satisfies Problem,
        { status: 400, headers: { "content-type": "application/problem+json" } },
      )
    }
    return HttpResponse.json(SESSION_PAYLOAD, {
      status: 200,
      headers: { "x-request-id": "trace-200" },
    })
  }),
  http.delete("/api/auth/session", () => new HttpResponse(null, { status: 204 })),

  // ---- W2-16 / W2-17 端点（默认 happy path；单测用 server.use 覆盖失败路径）----
  http.post("/api/auth/claim-registrations", async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>
    if (!body?.student_id || String(body.student_id).length !== 10) {
      return problemResponse(400, "INVALID_ARGUMENT", "学号必须为 10 位数字。")
    }
    return HttpResponse.json(CLAIMED_USER, { status: 201 })
  }),
  http.post("/api/auth/teacher-registrations", async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>
    if (!body?.invite_code) {
      return problemResponse(400, "INVALID_ARGUMENT", "邀请码无效。")
    }
    return HttpResponse.json(TEACHER_USER, { status: 201 })
  }),
  http.patch("/api/auth/password", () => new HttpResponse(null, { status: 204 })),
  http.get("/api/users/:id", ({ params }) => {
    if (params.id === "missing") {
      return problemResponse(404, "NOT_FOUND", "用户不存在。")
    }
    return HttpResponse.json(USER_DETAIL)
  }),
  http.patch("/api/users/:id", () => HttpResponse.json({ ...USER_DETAIL, name: "新名字" })),
]
