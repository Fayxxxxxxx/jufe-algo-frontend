/**
 * 侧栏菜单（W6-01）：nav.ts 是唯一菜单源。
 *
 * 覆盖：
 * - 未读徽标格式（0 不显示 / 1..99 原值 / >99 99+）；
 * - 角色过滤矩阵：游客 / 学生 / 助教 / 教师 / 管理员；
 * - 菜单覆盖附录 J 的静态页面入口（动态详情页不要求进侧栏）；
 * - 侧栏目标全部是站内绝对路径（配合路由对齐测试断言无死链）。
 */
import { describe, expect, it } from "vitest"
import {
  NAV_SECTIONS,
  formatUnreadBadge,
  navRouteTargets,
  roleVisible,
  visibleNavSections,
  type NavContext,
} from "@/app/nav"

const ctxOf = (role: "guest" | "STUDENT" | "ASSISTANT" | "TEACHER" | "ADMIN"): NavContext => ({
  isLogin: role !== "guest",
  isTeacher: role === "TEACHER",
  isStaff: role === "ASSISTANT" || role === "TEACHER" || role === "ADMIN",
  isAdmin: role === "ADMIN",
})

const routesOf = (role: "guest" | "STUDENT" | "ASSISTANT" | "TEACHER" | "ADMIN"): string[] =>
  navRouteTargets(ctxOf(role))

describe("侧栏未读徽标（W5-10）", () => {
  it("没有未读时不显示", () => {
    expect(formatUnreadBadge(0)).toBe("")
    expect(formatUnreadBadge(-1)).toBe("")
    expect(formatUnreadBadge(Number.NaN)).toBe("")
  })

  it("1..99 按原值显示", () => {
    expect(formatUnreadBadge(1)).toBe("1")
    expect(formatUnreadBadge(42)).toBe("42")
    expect(formatUnreadBadge(99)).toBe("99")
  })

  it("超过 99 统一显示 99+", () => {
    expect(formatUnreadBadge(100)).toBe("99+")
    expect(formatUnreadBadge(1234)).toBe("99+")
  })
})

describe("分组折叠标记（PR1 外壳）", () => {
  it("每个分组都有组标题且默认展开", () => {
    for (const section of NAV_SECTIONS) {
      expect(section.label, section.key + " 缺组标题").toBeTruthy()
      expect(section.defaultOpen, section.key + " 应默认展开").toBe(true)
    }
  })
})

describe("菜单角色过滤（附录 J §4 导航可见性）", () => {
  it("游客只看到登录/注册", () => {
    const sections = visibleNavSections(ctxOf("guest"))
    expect(sections.map((section) => section.key)).toEqual(["guest"])
    expect(routesOf("guest")).toEqual(["/login", "/register"])
  })

  it("学生看到用户菜单，但看不到 staff / 后台", () => {
    const sections = visibleNavSections(ctxOf("STUDENT"))
    expect(sections.map((section) => section.key)).toEqual(["main", "community", "mine"])
    const routes = routesOf("STUDENT")
    expect(routes).toContain("/training")
    expect(routes).toContain("/me/submissions")
    expect(routes).toContain("/me/favorites")
    expect(routes).toContain("/me/oj")
    expect(routes).toContain("/me/exports")
    expect(routes).toContain("/userscript")
    expect(routes).not.toContain("/coach/overview")
    expect(routes).not.toContain("/dashboard")
    expect(routes).not.toContain("/culture/review")
  })

  it("教师隐藏 OJ 绑定与我的导出，但保留个人任务/文化/公告", () => {
    const routes = routesOf("TEACHER")
    expect(routes).not.toContain("/me/oj")
    expect(routes).not.toContain("/me/exports")
    expect(routes).toContain("/me/profile")
    expect(routes).toContain("/tasks")
    expect(routes).toContain("/coach/overview")
    expect(routes).not.toContain("/dashboard")
  })

  it("助教看到 staff 菜单但看不到后台", () => {
    const routes = routesOf("ASSISTANT")
    expect(routes).toContain("/coach/overview")
    expect(routes).toContain("/culture/review")
    expect(routes).not.toContain("/dashboard")
  })

  it("管理员看到全部后台入口（A01~A11 + J 缺口的同步作业）", () => {
    const routes = routesOf("ADMIN")
    for (const path of [
      "/dashboard",
      "/dashboard/users",
      "/dashboard/teachers",
      "/dashboard/roster",
      "/dashboard/classes",
      "/dashboard/teams",
      "/dashboard/culture",
      "/dashboard/tasks",
      "/dashboard/bulletins",
      "/dashboard/system",
      "/dashboard/sync-jobs",
    ]) {
      expect(routes, "后台菜单缺少 " + path).toContain(path)
    }
  })

  it("roleVisible 对未知角色（undefined）默认可见，便于普通入口复用", () => {
    expect(roleVisible(undefined, ctxOf("STUDENT"))).toBe(true)
  })
})

describe("菜单覆盖附录 J 的静态入口", () => {
  it("学生 + staff + 管理员并集覆盖 J 的静态页面", () => {
    const all = new Set([
      ...routesOf("STUDENT"),
      ...routesOf("TEACHER"),
      ...routesOf("ADMIN"),
      ...routesOf("guest"),
    ])
    for (const path of [
      "/",
      "/training",
      "/me/profile",
      "/me/oj",
      "/userscript",
      "/me/submissions",
      "/me/exports",
      "/me/favorites",
      "/rank",
      "/teams",
      "/tasks",
      "/contests",
      "/culture",
      "/culture/review",
      "/bulletins",
      "/messages",
      "/messages/notifications",
      "/coach/overview",
      "/dashboard/culture",
      "/dashboard/system",
      "/dashboard/bulletins",
      "/login",
      "/register",
    ]) {
      expect(all, "菜单没有覆盖 " + path).toContain(path)
    }
  })

  it("比赛赛历已并入比赛页：侧栏只留「比赛」，不再单列赛历", () => {
    const routes = routesOf("STUDENT")
    expect(routes).toContain("/contests")
    expect(routes).not.toContain("/contest-calendar")
  })

  it("所有菜单目标都是站内绝对路径（配合路由对齐测试查死链）", () => {
    for (const role of ["guest", "STUDENT", "TEACHER", "ADMIN"] as const) {
      for (const path of routesOf(role)) {
        expect(path.startsWith("/"), path + " 不是站内绝对路径").toBe(true)
        expect(path.startsWith("//"), path + " 不能是协议相对地址").toBe(false)
      }
    }
  })
})
