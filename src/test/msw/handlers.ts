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

/** 后台用户列表 fixture（W2-18；学号/邮箱不在后台 UI 展示） */
export const ADMIN_USER_ROW = {
  id: "01930000-0000-7000-8000-000000000201",
  username: "s20230001",
  name: "张三",
  role: "STUDENT",
  status: "ACTIVE",
  student_id: "2202506853",
  email: null,
  avatar_url: "",
  admin_class_name: "2202 班",
}

/** 后台用户列表页（游标分页：第一页 next 有值，第二页 next=null） */
export const usersPage = (withNext: boolean) => ({
  items: [ADMIN_USER_ROW],
  self: "/api/users?limit=20",
  first: "/api/users?limit=20",
  prev: null,
  next: withNext ? "/api/users?limit=20&cursor=page2" : null,
  last: "/api/users?limit=20&cursor=page2",
})

/** 班级 fixture（W2-18） */
export const ADMIN_CLASS = {
  id: "01930000-0000-7000-8000-000000000301",
  type: "ADMIN",
  name: "2202 班",
  college: "信息管理学院",
  major: "计算机科学与技术",
  status: "ACTIVE",
  member_count: 2,
  created_at: "2026-12-08T08:00:00Z",
  updated_at: "2026-12-08T08:00:00Z",
}

export const classesPage = () => ({
  items: [ADMIN_CLASS],
  self: "/api/classes?limit=20",
  first: "/api/classes?limit=20",
  prev: null,
  next: null,
  last: "/api/classes?limit=20",
})

/** 班级成员 fixture：契约里 student_id/email 为 null（08 §0.1） */
export const CLASS_MEMBER = {
  id: "01930000-0000-7000-8000-000000000202",
  username: "s20230002",
  name: "李四",
  role: "STUDENT",
  status: "ACTIVE",
  student_id: null,
  email: null,
  avatar_url: "",
}

export const classMembersPage = () => ({
  items: [CLASS_MEMBER],
  self: "/api/classes/01930000-0000-7000-8000-000000000301/members?limit=50",
  first: "/api/classes/01930000-0000-7000-8000-000000000301/members?limit=50",
  prev: null,
  next: null,
  last: "/api/classes/01930000-0000-7000-8000-000000000301/members?limit=50",
})

/** 名单批次 fixture（W2-18；diff 结构与后端 DiffSummary 一致） */
export const ROSTER_BATCH = {
  id: "01930000-0000-7000-8000-000000000401",
  kind: "ADMIN",
  file_name: "rosters-2202.xlsx",
  file_size_bytes: 20480,
  file_sha256: "e".repeat(64),
  status: "PREVIEWED",
  total_rows: 3,
  added_rows: 2,
  updated_rows: 1,
  unchanged_rows: 0,
  diff: {
    total: 3,
    added: 2,
    updated: 1,
    unchanged: 0,
    changes: [
      {
        change: "ADDED",
        row: { RowNo: 2, StudentID: "2202506853", Name: "张三", ClassName: "2202 班" },
      },
      {
        change: "UPDATED",
        row: { RowNo: 3, StudentID: "2202506854", Name: "李四", ClassName: "2202 班" },
        previous: { StudentID: "2202506854", Name: "李四", ClassName: "2201 班" },
      },
    ],
  },
  uploaded_by: "01930000-0000-7000-8000-000000000001",
  created_at: "2026-12-08T08:10:00Z",
  committed_at: null,
}

export const rosterImportsPage = () => ({
  items: [ROSTER_BATCH],
  self: "/api/roster-imports?limit=20",
  first: "/api/roster-imports?limit=20",
  prev: null,
  next: null,
  last: "/api/roster-imports?limit=20",
})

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

  // ---- W2-18 后台端点（默认 happy path；用例用 server.use 覆盖 403/409/校验）----
  http.get("/api/users", () => HttpResponse.json(usersPage(true))),
  http.post(
    "/api/users/:id/password-resets",
    () =>
      // 测试替身，不是真实密码（低熵占位 + 显式放行，避免被密钥扫描误报）
      HttpResponse.json({ temporary_password: "changeme" }, { status: 200 }), // gitleaks:allow
  ),
  http.get("/api/classes", () => HttpResponse.json(classesPage())),
  http.post("/api/classes", () => HttpResponse.json(ADMIN_CLASS, { status: 201 })),
  http.patch("/api/classes/:id", () => HttpResponse.json(ADMIN_CLASS)),
  http.delete("/api/classes/:id", () => {
    // 有成员时 409（08 §2.5 #2）：默认放成功，用例用 server.use 覆盖
    return new HttpResponse(null, { status: 204 })
  }),
  http.get("/api/classes/:id/members", () => HttpResponse.json(classMembersPage())),
  http.post("/api/class-merges", () =>
    HttpResponse.json({ source_class: ADMIN_CLASS, target_class: ADMIN_CLASS, moved_members: 2 }),
  ),
  http.get("/api/roster-imports", () => HttpResponse.json(rosterImportsPage())),
  http.post("/api/roster-imports", () => HttpResponse.json(ROSTER_BATCH, { status: 201 })),
  http.get("/api/roster-imports/:id", () => HttpResponse.json(ROSTER_BATCH)),
  http.patch("/api/roster-imports/:id", () =>
    HttpResponse.json({
      ...ROSTER_BATCH,
      status: "COMMITTED",
      committed_at: "2026-12-08T08:20:00Z",
    }),
  ),
  http.get(
    "/api/roster-templates",
    () =>
      new HttpResponse(new Uint8Array([0x50, 0x4b, 0x03, 0x04]), {
        status: 200,
        headers: {
          "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "content-disposition":
            "attachment; filename=\"roster-admin.xlsx\"; filename*=UTF-8''%E5%90%8D%E5%8D%95.xlsx",
        },
      }),
  ),
]
