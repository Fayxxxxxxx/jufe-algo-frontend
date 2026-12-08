/**
 * F03：路由守卫测试（内存 history，直接跑真实路由表 + 真实守卫）。
 *
 * 覆盖：未登录跳登录并带 redirect、public 页放行、admin/staff 角色拦截到 /403、
 * 初始密码强制改密，以及本轮新增的 /culture/review（staff）、/me/exports（登录）、
 * /admin/*（adminGuard）、/bulletins/new（staff）可见性。
 */
import { beforeEach, describe, expect, it } from "vitest"
import { createPinia, setActivePinia } from "pinia"
import { createMemoryHistory, type Router } from "vue-router"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { createAppRouter } from "@/app/router"

/** 真实路由表 + 真实 beforeEach/afterEach（换内存 history，不启动整个 app） */
const buildRouter = (): Router => createAppRouter(createMemoryHistory())

const SESSION = (role: string, mustChangePassword = false) => ({
  user: {
    id: "01930000-0000-7000-8000-00000000000" + (role === "ADMIN" ? "3" : "4"),
    username: "u",
    name: "用户",
    role,
    student_id: null,
    avatar_url: "",
  },
  csrf_token: "d".repeat(64),
  must_change_password: mustChangePassword,
})

const mockSession = (role: string, mustChangePassword = false): void => {
  server.use(
    http.get("/api/auth/session", () => HttpResponse.json(SESSION(role, mustChangePassword))),
  )
}

describe("后台 adminGuard（W2-18 / W5）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("非管理员访问 /admin/* → /403（显式页，不静默回首页）", async () => {
    mockSession("STUDENT")
    const router = buildRouter()
    await router.push("/admin/operation-logs")
    expect(router.currentRoute.value.name).toBe("Forbidden")
    expect(router.currentRoute.value.query.reason).toBe("admin")
  })

  it("教师/助教访问 /admin/* 同样 403（后台只放管理员）", async () => {
    mockSession("TEACHER")
    const router = buildRouter()
    await router.push("/admin/system-configs")
    expect(router.currentRoute.value.name).toBe("Forbidden")
  })

  it("管理员访问 /admin/* 放行", async () => {
    mockSession("ADMIN")
    const router = buildRouter()
    await router.push("/admin/system-configs")
    expect(router.currentRoute.value.name).toBe("AdminSystemConfigs")
  })

  it("未登录访问 /admin/* → 先跳登录并带 redirect（不给 403）", async () => {
    const router = buildRouter()
    await router.push("/admin/operation-logs")
    expect(router.currentRoute.value.name).toBe("Login")
    expect(router.currentRoute.value.query.redirect).toBe("/admin/operation-logs")
  })

  it("管理员访问 /dashboard → 重定向到存在的后台页（不是 404）", async () => {
    mockSession("ADMIN")
    const router = buildRouter()
    await router.push("/dashboard")
    expect(router.currentRoute.value.name).not.toBe("NotFound")
    expect(router.currentRoute.value.name).toBe("AdminUsers")
    expect(router.currentRoute.value.path).toBe("/admin/users")
  })

  it("非管理员访问 /dashboard → /403（重定向目标的 adminGuard 生效）", async () => {
    mockSession("STUDENT")
    const router = buildRouter()
    await router.push("/dashboard")
    expect(router.currentRoute.value.name).toBe("Forbidden")
    expect(router.currentRoute.value.query.reason).toBe("admin")
  })
})

describe("初始密码强制改密守卫（W2-17）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("must_change_password=true 时访问其它私有页 → /me/profile", async () => {
    mockSession("ADMIN", true)
    const router = buildRouter()
    await router.push("/admin/users")
    expect(router.currentRoute.value.name).toBe("Profile")
    expect(router.currentRoute.value.query.mustChange).toBe("1")
  })

  it("must_change_password=true 时 /me/profile 本身放行", async () => {
    mockSession("STUDENT", true)
    const router = buildRouter()
    await router.push("/me/profile")
    expect(router.currentRoute.value.name).toBe("Profile")
  })

  it("must_change_password=false 时不影响正常路由", async () => {
    mockSession("ADMIN")
    const router = buildRouter()
    await router.push("/admin/users")
    expect(router.currentRoute.value.name).toBe("AdminUsers")
  })
})

describe("文化审核 staff 守卫（W5）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("学生访问 /culture/review → /403（requiresRole=staff）", async () => {
    mockSession("STUDENT")
    const router = buildRouter()
    await router.push("/culture/review")
    expect(router.currentRoute.value.name).toBe("Forbidden")
  })

  it("助教 / 教师 / 管理员访问 /culture/review 放行", async () => {
    for (const role of ["ASSISTANT", "TEACHER", "ADMIN"]) {
      setActivePinia(createPinia())
      mockSession(role)
      const router = buildRouter()
      await router.push("/culture/review")
      expect(router.currentRoute.value.name).toBe("CultureReview")
    }
  })

  it("未登录访问 /culture/review → 登录页并带 redirect", async () => {
    const router = buildRouter()
    await router.push("/culture/review")
    expect(router.currentRoute.value.name).toBe("Login")
    expect(router.currentRoute.value.query.redirect).toBe("/culture/review")
  })
})

describe("我的导出（W5）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("未登录访问 /me/exports → 登录页并带 redirect", async () => {
    const router = buildRouter()
    await router.push("/me/exports")
    expect(router.currentRoute.value.name).toBe("Login")
    expect(router.currentRoute.value.query.redirect).toBe("/me/exports")
  })

  it("学生登录后可进 /me/exports", async () => {
    mockSession("STUDENT")
    const router = buildRouter()
    await router.push("/me/exports")
    expect(router.currentRoute.value.name).toBe("MyExports")
  })
})

describe("路由守卫（F03）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("未登录访问私有页 → /login?redirect=<原路径>", async () => {
    const router = buildRouter()
    await router.push("/culture")
    expect(router.currentRoute.value.name).toBe("Login")
    expect(router.currentRoute.value.query.redirect).toBe("/culture")
  })

  it("公开页未登录直接放行", async () => {
    const router = buildRouter()
    await router.push("/login")
    expect(router.currentRoute.value.name).toBe("Login")
  })

  it("学生访问 /admin/users → /403（显式页，不静默回首页）", async () => {
    mockSession("STUDENT")
    const router = buildRouter()
    await router.push("/admin/users")
    expect(router.currentRoute.value.name).toBe("Forbidden")
  })

  it("管理员访问 /admin/users 放行", async () => {
    mockSession("ADMIN")
    const router = buildRouter()
    await router.push("/admin/users")
    expect(router.currentRoute.value.name).toBe("AdminUsers")
  })

  it("发布公告 staff 守卫：学生 403，教师放行；学生仍可投稿 /culture/new", async () => {
    mockSession("STUDENT")
    const studentRouter = buildRouter()
    await studentRouter.push("/bulletins/new")
    expect(studentRouter.currentRoute.value.name).toBe("Forbidden")

    setActivePinia(createPinia())
    mockSession("STUDENT")
    const editorRouter = buildRouter()
    await editorRouter.push("/culture/new")
    expect(editorRouter.currentRoute.value.name).toBe("CultureNew")

    setActivePinia(createPinia())
    mockSession("TEACHER")
    const teacherRouter = buildRouter()
    await teacherRouter.push("/bulletins/new")
    expect(teacherRouter.currentRoute.value.name).toBe("BulletinNew")
  })
})
