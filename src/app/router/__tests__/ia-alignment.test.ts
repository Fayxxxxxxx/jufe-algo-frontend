/**
 * 附录 J 路由/菜单全量对齐（W6-01）。
 *
 * 结构断言（不起页面）：
 * - J §1/§2 的 42 个页面 + 全部路由（含 /messages/:conversationId、/dashboard/roster/:batchId）
 *   都能被 router.resolve 命中，且不是 404 兜底；
 * - 每个页面路由都是 () => import(...) 懒加载，且没有重定向冒充页面；
 * - 已合并的页面（/contest-calendar）保留永久 redirect，不留死链；
 * - 角色守卫统一 meta.requiresRole（staff/admin），后台 A01~A11 全部 = admin；
 * - 旧 /admin/* 全部 redirect 到 /dashboard/*（无死链）；
 * - nav.ts 的每个菜单目标都能 resolve（无死链）。
 */
import { describe, expect, it } from "vitest"
import { createMemoryHistory, type RouteRecordRaw } from "vue-router"
import { createAppRouter, routes } from "@/app/router"
import { navRouteTargets, type NavContext } from "@/app/nav"

interface JPage {
  id: string
  path: string
  requiresRole?: "staff" | "admin"
}

/** 附录 J §1 的页面（P19/P25 各两条路由；A08 复用 P26 组件但仍是独立路由） */
const J_PAGES: JPage[] = [
  { id: "P01", path: "/login" },
  { id: "P02", path: "/register" },
  { id: "P03", path: "/plugin/authorize" },
  { id: "P04", path: "/" },
  { id: "P05", path: "/training" },
  { id: "P06", path: "/users/:id" },
  { id: "P07", path: "/me/profile" },
  { id: "P08", path: "/me/oj" },
  { id: "P09", path: "/userscript" },
  { id: "P10", path: "/me/submissions" },
  { id: "P11", path: "/me/exports" },
  { id: "P12", path: "/me/favorites" },
  { id: "P13", path: "/rank" },
  { id: "P14", path: "/classes/:id" },
  { id: "P15", path: "/teams" },
  { id: "P16", path: "/teams/:id" },
  { id: "P17", path: "/tasks" },
  { id: "P18", path: "/tasks/:id" },
  { id: "P19a", path: "/tasks/new" },
  { id: "P19b", path: "/tasks/:id/edit" },
  { id: "P20", path: "/contests" },
  { id: "P21", path: "/contests/:id" },
  { id: "P23", path: "/culture" },
  { id: "P24", path: "/culture/:id" },
  { id: "P25a", path: "/culture/new" },
  { id: "P25b", path: "/culture/:id/edit" },
  { id: "P26", path: "/culture/review", requiresRole: "staff" },
  { id: "P27", path: "/culture/honors" },
  { id: "P28", path: "/bulletins" },
  { id: "P29a", path: "/messages" },
  { id: "P29b", path: "/messages/:conversationId" },
  { id: "P30", path: "/coach/overview", requiresRole: "staff" },
  { id: "P31", path: "/403" },
  { id: "P32", path: "/:pathMatch(.*)*" },
  { id: "A01", path: "/dashboard", requiresRole: "admin" },
  { id: "A02", path: "/dashboard/users", requiresRole: "admin" },
  { id: "A03", path: "/dashboard/teachers", requiresRole: "admin" },
  { id: "A04", path: "/dashboard/roster", requiresRole: "admin" },
  { id: "A05", path: "/dashboard/roster/:batchId", requiresRole: "admin" },
  { id: "A06", path: "/dashboard/classes", requiresRole: "admin" },
  { id: "A07", path: "/dashboard/teams", requiresRole: "admin" },
  { id: "A08", path: "/dashboard/culture", requiresRole: "admin" },
  { id: "A09", path: "/dashboard/tasks", requiresRole: "admin" },
  { id: "A10", path: "/dashboard/bulletins", requiresRole: "admin" },
  { id: "A11", path: "/dashboard/system", requiresRole: "admin" },
]

/** 旧后台路径 → 新路径（W6-01b：保留 redirect，避免死链） */
const LEGACY_REDIRECTS: { from: string; to: string }[] = [
  { from: "/admin", to: "/dashboard" },
  { from: "/admin/users", to: "/dashboard/users" },
  { from: "/admin/teachers", to: "/dashboard/teachers" },
  { from: "/admin/roster", to: "/dashboard/roster" },
  { from: "/admin/classes", to: "/dashboard/classes" },
  { from: "/admin/teams", to: "/dashboard/teams" },
  { from: "/admin/tasks", to: "/dashboard/tasks" },
  { from: "/admin/sync-jobs", to: "/dashboard/sync-jobs" },
  { from: "/admin/operation-logs", to: "/dashboard/system?tab=logs" },
  { from: "/admin/system-configs", to: "/dashboard/system?tab=config" },
]

const MATERIALIZED: Record<string, string> = {
  ":id": "01930000-0000-7000-8000-000000000001",
  ":batchId": "01930000-0000-7000-8000-000000000401",
  ":conversationId": "01930000-0000-7000-8000-000000000501",
  ":pathMatch(.*)*": "definitely-not-a-real-page",
}

const materialize = (path: string): string => {
  let result = path
  for (const [param, value] of Object.entries(MATERIALIZED)) {
    result = result.split(param).join(value)
  }
  return result
}

const flatten = (records: RouteRecordRaw[]): RouteRecordRaw[] => {
  const out: RouteRecordRaw[] = []
  for (const record of records) {
    out.push(record)
    if (record.children?.length) out.push(...flatten(record.children))
  }
  return out
}

const ALL_ROUTES = flatten(routes)
const byPath = new Map(ALL_ROUTES.map((record) => [record.path, record]))

const ALL_ROLES: NavContext[] = [
  { isLogin: false, isTeacher: false, isStaff: false, isAdmin: false },
  { isLogin: true, isTeacher: false, isStaff: false, isAdmin: false },
  { isLogin: true, isTeacher: false, isStaff: true, isAdmin: false },
  { isLogin: true, isTeacher: true, isStaff: true, isAdmin: false },
  { isLogin: true, isTeacher: false, isStaff: true, isAdmin: true },
]

describe("附录 J 路由全量对齐（W6-01）", () => {
  it("J 的页面路由全部存在且可 resolve 到非 404", () => {
    const router = createAppRouter(createMemoryHistory())
    for (const page of J_PAGES) {
      const resolved = router.resolve(materialize(page.path))
      if (page.path === "/:pathMatch(.*)*") {
        // 兜底路由自身就叫 NotFound：断言它命中 catch-all 记录，而不是"没匹配到任何路由"
        expect(resolved.name).toBe("NotFound")
        expect(resolved.matched.at(-1)?.path).toBe("/:pathMatch(.*)*")
        continue
      }
      expect(resolved.name, page.id + " " + page.path + " 解析为 404").not.toBe("NotFound")
      expect(resolved.matched.length, page.id + " " + page.path + " 没有命中记录").toBeGreaterThan(
        0,
      )
    }
  })

  it("每个页面路由都用 component: () => import(...) 懒加载（不使用静态组件）", () => {
    for (const page of J_PAGES) {
      const record = byPath.get(page.path)
      expect(record, page.id + " " + page.path + " 没有路由记录").toBeTruthy()
      expect(typeof record?.component, page.id + " " + page.path + " 不是懒加载组件").toBe(
        "function",
      )
      expect((record?.component as () => unknown).constructor.name).toBe("Function")
    }
    // 路由源码里的每个 component 都必须是函数（静态 import 的组件对象会在这里红）
    for (const record of ALL_ROUTES) {
      if (record.redirect) continue
      expect(typeof record.component, record.path + " 不是懒加载").toBe("function")
    }
  })

  it("角色守卫用统一 meta.requiresRole（staff / admin），后台全部 admin", () => {
    for (const page of J_PAGES) {
      if (page.requiresRole) {
        const record = byPath.get(page.path)
        expect(record?.meta?.requiresRole, page.id + " " + page.path).toBe(page.requiresRole)
      }
    }
    for (const record of ALL_ROUTES) {
      if (record.path === "/dashboard" || record.path.startsWith("/dashboard/")) {
        expect(record.meta?.requiresRole, record.path + " 后台路由必须 requiresRole=admin").toBe(
          "admin",
        )
      }
    }
  })

  it("只有 /login、/register、404 是 public（其余都要会话）", () => {
    const publicPaths = ALL_ROUTES.filter((record) => record.meta?.public === true).map(
      (record) => record.path,
    )
    expect(publicPaths.sort()).toEqual(["/:pathMatch(.*)*", "/login", "/register"])
  })

  it("旧 /admin/* 全部 redirect 到 /dashboard/*（无死链）", () => {
    for (const legacy of LEGACY_REDIRECTS) {
      const record = byPath.get(legacy.from)
      expect(record, legacy.from + " 缺少兼容 redirect").toBeTruthy()
      expect(typeof record?.redirect, legacy.from).toBe("string")
      const target = String(record?.redirect)
      expect(target.startsWith(legacy.to.split("?")[0]), legacy.from + " → " + target).toBe(true)
    }
    expect(byPath.get("/admin/roster/:batchId")?.redirect).toBe("/dashboard/roster/:batchId")
  })

  it("已合并的页面保留永久 redirect（比赛赛历 → 比赛页赛历 tab）", () => {
    const record = byPath.get("/contest-calendar")
    expect(record, "/contest-calendar 缺少兼容 redirect").toBeTruthy()
    expect(record?.redirect).toEqual({ path: "/contests", query: { tab: "calendar" } })
  })

  it("导航菜单的每个目标都能 resolve（无死链）", () => {
    const router = createAppRouter(createMemoryHistory())
    const targets = new Set(ALL_ROLES.flatMap((ctx) => navRouteTargets(ctx)))
    expect(targets.size).toBeGreaterThan(30)
    for (const target of targets) {
      const resolved = router.resolve(target)
      expect(resolved.name, "菜单目标解析失败：" + target).not.toBe("NotFound")
      expect(resolved.matched.length, "菜单目标没有命中记录：" + target).toBeGreaterThan(0)
    }
  })

  it("侧栏不能把非管理员导向后台（菜单角色过滤）", () => {
    const studentTargets = navRouteTargets(ALL_ROLES[1] as NavContext)
    expect(studentTargets.filter((path) => path.startsWith("/dashboard"))).toEqual([])
    const staffTargets = navRouteTargets(ALL_ROLES[2] as NavContext)
    expect(staffTargets.filter((path) => path.startsWith("/dashboard"))).toEqual([])
  })
})
