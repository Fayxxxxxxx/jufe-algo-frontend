/**
 * W6-01 新增页面的五态与关键口径（训练 / 他人主页 / 我的提交 / 收藏 / 插件说明 /
 * 全组状态 / 后台首页 / 运维系统 / 名单预览 / 后台文化 / 后台公告）。
 *
 * 每个页面至少覆盖：成功渲染 + 错误或空态 +（可触发的）无权限；长文本由组件 LongText 承担。
 * MSW onUnhandledRequest=error，所以每个用例只 mock 该页真正会发的请求。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount, flushPromises } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse, USER_STATISTICS, HEATMAP } from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"

const routerState = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  params: {} as Record<string, string>,
  query: {} as Record<string, string>,
}))

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({
      push: routerState.push,
      replace: routerState.replace,
      currentRoute: { value: { name: "Test", params: routerState.params } },
    }),
    useRoute: () => ({ params: routerState.params, query: routerState.query }),
    RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
  }
})

import TrainingPage from "@/pages/training/TrainingPage.vue"
import UserProfilePage from "@/pages/user-profile/UserProfilePage.vue"
import MySubmissionsPage from "@/pages/me/submissions/MySubmissionsPage.vue"
import FavoritesPage from "@/pages/favorites/FavoritesPage.vue"
import UserscriptHelpPage from "@/pages/userscript-help/UserscriptHelpPage.vue"
import CoachOverviewPage from "@/pages/coach-overview/CoachOverviewPage.vue"
import AdminHomePage from "@/pages/admin/home/AdminHomePage.vue"
import AdminSystemPage from "@/pages/admin/system/AdminSystemPage.vue"
import AdminRosterPreviewPage from "@/pages/admin/roster-preview/AdminRosterPreviewPage.vue"
import AdminCulturePage from "@/pages/admin/culture/AdminCulturePage.vue"
import AdminBulletinsPage from "@/pages/admin/bulletins/AdminBulletinsPage.vue"
import { ROSTER_BATCH } from "@/test/msw/handlers"

const stubs = {
  "font-awesome-icon": true,
  AppButton: { template: '<button v-bind="$attrs" @click="$emit(\'click\')"><slot /></button>' },
  ConfirmDialog: { template: "<div />" },
}

const mountPage = (component: unknown) =>
  mount(component as never, {
    attachTo: document.body,
    global: { stubs },
  })

const seed = (role = "STUDENT") => {
  useAuthStore().setSession({
    user: {
      id: "01930000-0000-7000-8000-000000000101",
      username: "s20230001",
      name: "张三",
      role: role as never,
      student_id: "2202506853",
      avatar_url: "",
    },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

const PAGE_LINKS = (path: string) => ({
  self: path,
  first: path,
  prev: null,
  next: null,
  last: path,
})

const CLASS = {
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

const CLASS_STATS = {
  class_id: CLASS.id,
  class_name: CLASS.name,
  member_count: 12,
  total_ac: 5230,
  avg_ac: 435.83,
  week_ac: 412,
  active_members: 9,
  members: [],
  daily_series: [],
  teams: [],
  availability: {
    submit_history_available: true,
    ac_detail_available: false,
    excluded_platforms: ["LEETCODE"],
  },
}

const CULTURE_ITEM = {
  id: "01930000-0000-7900-8000-000000000001",
  category: "NOTE",
  status: "PENDING",
  title: "校队冬季招新题解（待审）",
  summary: "摘要",
  cover_asset_id: null,
  author_id: "01930000-0000-7000-8000-000000000101",
  author_name: "张三",
  pinned: false,
  published_at: null,
  reject_reason: null,
  view_count: 0,
  like_count: 0,
  favorite_count: 0,
  tags: [],
  created_at: "2026-12-08T08:00:00Z",
  updated_at: "2026-12-08T08:00:00Z",
}

const SUBMISSION = {
  id: "01930000-0000-7a00-8000-000000000001",
  user_id: "01930000-0000-7000-8000-000000000101",
  platform: "CODEFORCES",
  problem_key: "CF2000A",
  problem_name: "一道名字非常非常长的题目：树上的动态规划与虚树优化（加强版）",
  external_submit_id: "sub-1",
  verdict: "WRONG_ANSWER",
  language: "C++20",
  submitted_at: "2026-12-08T12:30:00Z",
  created_at: "2026-12-08T12:30:00Z",
}

describe("P05 训练页 /training", () => {
  beforeEach(() => setActivePinia(createPinia()))

  it("成功：战报 + 热力图 + 月度趋势（趋势注脚说明力扣仅汇总）", async () => {
    seed()
    server.use(
      http.get("/api/users/:id/statistics", () => HttpResponse.json(USER_STATISTICS)),
      http.get("/api/users/:id/statistics/heatmap", () =>
        HttpResponse.json({
          ...HEATMAP,
          days: [
            { date: "2026-11-01", submits: 3, ac: 1 },
            { date: "2026-11-02", submits: 5, ac: 2 },
            { date: "2026-12-01", submits: 7, ac: null },
          ],
        }),
      ),
    )
    const wrapper = mountPage(TrainingPage)
    await vi.waitFor(() => expect(wrapper.findAll(".bar").length).toBe(2))
    expect(wrapper.text()).toContain("近 12 个月提交趋势")
    expect(wrapper.text()).toContain("近 2 个月合计提交 15 次")
    expect(wrapper.text()).toContain("力扣每日 AC 明细不可用")
    wrapper.unmount()
  })

  it("错误：统计 500 → ErrorState + 重试（热力图/趋势不受影响）", async () => {
    seed()
    server.use(
      http.get("/api/users/:id/statistics", () =>
        problemResponse(500, "INTERNAL", "统计服务暂时不可用"),
      ),
      http.get("/api/users/:id/statistics/heatmap", () => HttpResponse.json(HEATMAP)),
    )
    const wrapper = mountPage(TrainingPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("统计服务暂时不可用"))
    expect(wrapper.text()).toContain("重试")
    await vi.waitFor(() => expect(wrapper.text()).toContain("近 12 个月提交趋势"))
    wrapper.unmount()
  })
})

describe("P06 他人主页 /users/:id", () => {
  beforeEach(() => setActivePinia(createPinia()))

  it("成功：资料 + 统计 + 班级统计 + 班级链接", async () => {
    seed()
    routerState.params = { id: "01930000-0000-7000-8000-000000000101" }
    server.use(
      http.get("/api/users/:id", () =>
        HttpResponse.json({
          id: "01930000-0000-7000-8000-000000000101",
          username: "s20230001",
          name: "张三",
          role: "STUDENT",
          status: "ACTIVE",
          student_id: "2202506853",
          email: null,
          avatar_url: "",
          admin_class_id: CLASS.id,
          admin_class_name: CLASS.name,
          elective_class_id: null,
          elective_class_name: null,
          created_at: "2026-12-08T10:00:00Z",
        }),
      ),
      http.get("/api/users/:id/statistics", () => HttpResponse.json(USER_STATISTICS)),
      http.get("/api/users/:id/statistics/heatmap", () => HttpResponse.json(HEATMAP)),
      http.get("/api/classes/:id/statistics", () => HttpResponse.json(CLASS_STATS)),
    )
    const wrapper = mountPage(UserProfilePage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("@s20230001"))
    expect(wrapper.text()).toContain("资料")
    expect(wrapper.text()).toContain(CLASS.name)
    await vi.waitFor(() => expect(wrapper.text()).toContain("435.8"))
    wrapper.unmount()
  })

  it("无权限：403 → NoPermission", async () => {
    seed()
    routerState.params = { id: "01930000-0000-7000-8000-000000000101" }
    server.use(
      http.get("/api/users/:id", () => problemResponse(403, "PERMISSION_DENIED", "无权查看")),
    )
    const wrapper = mountPage(UserProfilePage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("没有访问权限"))
    wrapper.unmount()
  })
})

describe("P10 我的提交 /me/submissions", () => {
  beforeEach(() => setActivePinia(createPinia()))

  it("成功：列表 + 判题徽章 + 力扣无流水说明", async () => {
    seed()
    server.use(
      http.get("/api/submissions", () =>
        HttpResponse.json({
          items: [SUBMISSION],
          availability: {
            history_available: true,
            excluded_platforms: ["LEETCODE"],
            reason: null,
          },
          ...PAGE_LINKS("/api/submissions"),
        }),
      ),
    )
    const wrapper = mountPage(MySubmissionsPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("CF2000A"))
    expect(wrapper.find('[data-testid="submission-verdict"]').text()).toBe("WA")
    expect(wrapper.text()).toContain("力扣没有提交流水")
    expect(wrapper.text()).toContain("已经到底了")
    wrapper.unmount()
  })

  it("空态（无任何提交）→ 清空筛选出口；403 → NoPermission", async () => {
    seed()
    server.use(
      http.get("/api/submissions", () =>
        HttpResponse.json({
          items: [],
          availability: { history_available: true, excluded_platforms: [], reason: null },
          ...PAGE_LINKS("/api/submissions"),
        }),
      ),
    )
    const wrapper = mountPage(MySubmissionsPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("没有匹配的提交记录"))
    expect(wrapper.find('[data-testid="submissions-empty-action"]').exists()).toBe(true)
    wrapper.unmount()

    server.use(
      http.get("/api/submissions", () => problemResponse(403, "PERMISSION_DENIED", "无权查看")),
    )
    const forbidden = mountPage(MySubmissionsPage)
    await vi.waitFor(() => expect(forbidden.text()).toContain("没有访问权限"))
    forbidden.unmount()
  })
})

describe("P12 我的收藏 /me/favorites", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
  })

  it("本机快照：写入后渲染收藏卡片，并明示服务端接口缺口", async () => {
    seed()
    localStorage.setItem(
      "jufe.favorites.v1.01930000-0000-7000-8000-000000000101",
      JSON.stringify([
        {
          id: CULTURE_ITEM.id,
          category: "NOTE",
          title: "收藏的文章标题",
          summary: "摘要",
          cover_asset_id: null,
          author_name: "张三",
          tags: [],
          published_at: "2026-12-08T08:00:00Z",
          favorited_at: "2026-12-08T09:00:00Z",
        },
      ]),
    )
    const wrapper = mountPage(FavoritesPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("收藏的文章标题"))
    expect(wrapper.text()).toContain("服务端尚未提供「我的收藏」列表接口")
    wrapper.unmount()
  })

  it("空态：没有快照 → EmptyState + 去文化天地", async () => {
    seed()
    const wrapper = mountPage(FavoritesPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("还没有收藏任何文章"))
    expect(wrapper.find('[data-testid="favorites-empty-action"]').exists()).toBe(true)
    wrapper.unmount()
  })
})

describe("P09 插件安装说明 /userscript", () => {
  it("展示版本/协议要求，且页面不写死 IP", async () => {
    const wrapper = mountPage(UserscriptHelpPage)
    expect(wrapper.text()).toContain("插件安装说明")
    expect(wrapper.text()).toContain("0.3.0")
    expect(wrapper.text()).toContain("0.2.0")
    expect(wrapper.text()).toContain("插件协议版本")
    expect(wrapper.text()).not.toContain("47.98")
    expect(wrapper.text()).not.toContain("https://47.")
    wrapper.unmount()
  })
})

describe("P30 全组状态 /coach/overview", () => {
  beforeEach(() => setActivePinia(createPinia()))

  it("成功：班级列表 + 班级统计 + 班内榜", async () => {
    seed("TEACHER")
    server.use(
      http.get("/api/classes", () =>
        HttpResponse.json({ items: [CLASS], ...PAGE_LINKS("/api/classes") }),
      ),
      http.get("/api/classes/:id/statistics", () => HttpResponse.json(CLASS_STATS)),
      http.get("/api/rankings", () =>
        HttpResponse.json({
          items: [],
          scope: "CLASS",
          period: "CAREER",
          generated_at: "2026-12-09T01:30:00Z",
          expires_at: "2026-12-09T02:30:00Z",
          ...PAGE_LINKS("/api/rankings"),
        }),
      ),
    )
    const wrapper = mountPage(CoachOverviewPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("2202 班"))
    expect(wrapper.text()).toContain("班级列表")
    await vi.waitFor(() => expect(wrapper.text()).toContain("435.8"))
    expect(wrapper.text()).toContain("班内榜")
    wrapper.unmount()
  })

  it("无权限：班级列表 403 → NoPermission", async () => {
    seed()
    server.use(
      http.get("/api/classes", () => problemResponse(403, "PERMISSION_DENIED", "非 staff")),
    )
    const wrapper = mountPage(CoachOverviewPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("没有访问权限"))
    wrapper.unmount()
  })
})

describe("A01 后台首页 /dashboard", () => {
  beforeEach(() => setActivePinia(createPinia()))

  it("成功：文化待审数 + 失败导入数", async () => {
    seed("ADMIN")
    server.use(
      http.get("/api/culture/articles", () =>
        HttpResponse.json({
          items: [CULTURE_ITEM, CULTURE_ITEM],
          ...PAGE_LINKS("/api/culture/articles"),
        }),
      ),
      http.get("/api/roster-imports", () =>
        HttpResponse.json({
          items: [{ ...ROSTER_BATCH, status: "FAILED" }],
          ...PAGE_LINKS("/api/roster-imports"),
        }),
      ),
    )
    const wrapper = mountPage(AdminHomePage)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="admin-home-pending-count"]').text()).toBe("2"),
    )
    expect(wrapper.find('[data-testid="admin-home-failed-count"]').text()).toBe("1")
    wrapper.unmount()
  })

  it("无权限：任一接口 403 → NoPermission", async () => {
    seed()
    server.use(
      http.get("/api/culture/articles", () =>
        problemResponse(403, "PERMISSION_DENIED", "非管理员"),
      ),
      http.get("/api/roster-imports", () =>
        HttpResponse.json({ items: [], ...PAGE_LINKS("/api/roster-imports") }),
      ),
    )
    const wrapper = mountPage(AdminHomePage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("没有访问权限"))
    wrapper.unmount()
  })
})

describe("A11 运维与系统 /dashboard/system", () => {
  beforeEach(() => setActivePinia(createPinia()))

  it("探活成功：/healthz JSON → 正常；操作日志分区可渲染", async () => {
    seed("ADMIN")
    server.use(
      http.get("/healthz", () =>
        HttpResponse.json({ status: "ok", checks: { db: "ok", migration: "ok", river: 0 } }),
      ),
      http.get("/api/operation-logs", () =>
        HttpResponse.json({ items: [], ...PAGE_LINKS("/api/operation-logs") }),
      ),
    )
    const wrapper = mountPage(AdminSystemPage)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="system-health-status"]').text()).toBe("正常"),
    )
    expect(wrapper.text()).toContain("操作日志")
    expect(wrapper.find('[data-testid="system-tab-config"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("探活降级：拿到 HTML（SPA 兜底）→ 提示网关未暴露，不假装正常", async () => {
    seed("ADMIN")
    server.use(
      http.get("/healthz", () => HttpResponse.html("<!doctype html><html><body>spa</body></html>")),
      http.get("/api/operation-logs", () =>
        HttpResponse.json({ items: [], ...PAGE_LINKS("/api/operation-logs") }),
      ),
    )
    const wrapper = mountPage(AdminSystemPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("没有拿到后端 JSON"))
    expect(wrapper.find('[data-testid="system-health-status"]').text()).not.toBe("正常")
    wrapper.unmount()
  })
})

describe("A05 名单预览 /dashboard/roster/:batchId", () => {
  beforeEach(() => setActivePinia(createPinia()))

  it("成功：渲染批次与差异表；提交 409 保留页面并提示", async () => {
    seed("ADMIN")
    routerState.params = { batchId: ROSTER_BATCH.id }
    let committed = 0
    server.use(
      http.get("/api/roster-imports/:id", () => HttpResponse.json(ROSTER_BATCH)),
      http.patch("/api/roster-imports/:id", () => {
        committed += 1
        return problemResponse(409, "ABORTED", "批次已被提交（CAS 冲突）")
      }),
    )
    const wrapper = mountPage(AdminRosterPreviewPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain(ROSTER_BATCH.file_name))
    expect(wrapper.text()).toContain("名单预览")
    const commit = wrapper.findAll("button").find((item) => item.text().includes("确认"))
    expect(commit, "差异表应有提交按钮").toBeTruthy()
    await commit!.trigger("click")
    await vi.waitFor(() => expect(committed).toBe(1))
    expect(wrapper.text()).toContain(ROSTER_BATCH.file_name)
    wrapper.unmount()
  })
})

describe("A08 后台文化审核 / A10 后台公告", () => {
  beforeEach(() => setActivePinia(createPinia()))

  it("A08 复用审核台（P26），渲染待审列表", async () => {
    seed("ADMIN")
    server.use(
      http.get("/api/culture/articles", () =>
        HttpResponse.json({ items: [CULTURE_ITEM], ...PAGE_LINKS("/api/culture/articles") }),
      ),
    )
    const wrapper = mountPage(AdminCulturePage)
    await vi.waitFor(() => expect(wrapper.text()).toContain(CULTURE_ITEM.title))
    expect(wrapper.text()).toContain("文化审核台")
    expect(wrapper.text()).toContain("同一个审核组件")
    await flushPromises()
    wrapper.unmount()
  })

  it("A10 复用公告列表，渲染公告与 staff 动作", async () => {
    seed("ADMIN")
    const bulletin = {
      id: "01930000-0000-7b00-8000-000000000001",
      title: "关于冬季训练的公告",
      is_pinned: true,
      author_id: "01930000-0000-7000-8000-000000000102",
      author_name: "系统管理员",
      created_at: "2026-12-08T08:00:00Z",
      updated_at: "2026-12-08T08:00:00Z",
    }
    server.use(
      http.get("/api/bulletins", () =>
        HttpResponse.json({ items: [bulletin], ...PAGE_LINKS("/api/bulletins") }),
      ),
    )
    const wrapper = mountPage(AdminBulletinsPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain(bulletin.title))
    expect(wrapper.find('[data-testid="bulletin-new"]').exists()).toBe(true)
    expect(wrapper.text()).toContain("后台公告管理复用 P28")
    wrapper.unmount()
  })
})
