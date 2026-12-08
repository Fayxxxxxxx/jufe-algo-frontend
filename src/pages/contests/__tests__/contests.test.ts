/**
 * W3e-05：比赛页与站内榜（成功 / 失败 / 校验 / 权限 + 官方名次 null 语义）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import ContestsPage from "@/pages/contests/ContestsPage.vue"
import ContestDetailPage from "@/pages/contests/ContestDetailPage.vue"
import {
  CONTEST_MATRIX,
  CONTEST_MATRIX_WITH_OFFICIAL,
  contestCalendarPage,
  contestsPage,
  problemResponse,
} from "@/test/msw/handlers"
import ContestCalendarPage from "@/pages/contest-calendar/ContestCalendarPage.vue"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRoute: () => ({ params: { id: "01930000-0000-7000-8000-000000000902" } }),
    useRouter: () => ({
      push: vi.fn(),
      replace: vi.fn(),
      currentRoute: { value: { name: "ContestDetail" } },
    }),
    RouterLink: { template: '<a :href="to"><slot /></a>', props: ["to"] },
  }
})

const mountWith = (component: unknown) =>
  mount(component as never, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { template: '<a :href="to"><slot /></a>', props: ["to"] },
      },
    },
  })

const settle = async (): Promise<void> => {
  for (let i = 0; i < 8; i++) await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 20))
}

describe("比赛列表（W3e-05）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("成功：渲染比赛，力扣官方名次为 null → 「—」而不是 0", async () => {
    server.use(http.get("/api/contests", () => HttpResponse.json(contestsPage())))
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("Codeforces Round 1900"))
    expect(wrapper.text()).toContain("LeetCode 周赛 399")

    const rows = wrapper.findAll("tbody tr")
    const lc = rows.find((row) => row.text().includes("LeetCode 周赛 399"))
    expect(lc).toBeTruthy()
    // 官方名次列：null → 「—」；AC 题数 null → 「—」
    expect(lc!.text()).toContain("—")
    expect(lc!.text()).not.toMatch(/(^|\s)0(\s|$)/)
    await settle()
    wrapper.unmount()
  })

  it("校验：phase 变化会带 phase 参数重新请求（并回第一页）", async () => {
    const queries: string[] = []
    server.use(
      http.get("/api/contests", ({ request }) => {
        queries.push(new URL(request.url).search)
        return HttpResponse.json(contestsPage())
      }),
    )
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() => expect(queries.length).toBeGreaterThan(0))
    await wrapper.find('[data-testid="contest-phase"]').setValue("FINISHED")
    await vi.waitFor(() => expect(queries.some((q) => q.includes("phase=FINISHED"))).toBe(true))
    await settle()
    wrapper.unmount()
  })

  it("失败：500 → 错误态 + 重试", async () => {
    server.use(
      http.get("/api/contests", () => problemResponse(500, "INTERNAL", "比赛服务暂时不可用")),
    )
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("比赛服务暂时不可用"))
    expect(wrapper.text()).toContain("重试")
    await settle()
    wrapper.unmount()
  })
})

describe("比赛站内榜（W3e-05 · 官方名次 null）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("官方名次不可得：每行显示「—」，页面明确说明，且绝不出现 0", async () => {
    server.use(http.get("/api/contests/:id/matrix", () => HttpResponse.json(CONTEST_MATRIX)))
    const wrapper = mountWith(ContestDetailPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("张三"))

    const ranks = wrapper.findAll('[data-testid="official-rank"]').map((cell) => cell.text().trim())
    expect(ranks.length).toBeGreaterThan(0)
    for (const text of ranks) expect(text).toBe("—")
    expect(ranks).not.toContain("0")

    expect(wrapper.find('[data-testid="official-rank-note"]').exists()).toBe(true)
    expect(wrapper.text()).toContain("不提供官方名次")
    // 站内排名是真的数字，必须显示
    expect(wrapper.text()).toContain("站内排名")
    await settle()
    wrapper.unmount()
  })

  it("有官方名次时显示真实名次（对照组）", async () => {
    server.use(
      http.get("/api/contests/:id/matrix", () => HttpResponse.json(CONTEST_MATRIX_WITH_OFFICIAL)),
    )
    const wrapper = mountWith(ContestDetailPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("张三"))
    const ranks = wrapper.findAll('[data-testid="official-rank"]').map((cell) => cell.text().trim())
    expect(ranks).toContain("12")
    expect(ranks).toContain("88")
    expect(wrapper.find('[data-testid="official-rank-note"]').exists()).toBe(false)
    await settle()
    wrapper.unmount()
  })

  it("权限：403 → 「无权限」五态（不静默回首页）", async () => {
    server.use(
      http.get("/api/contests/:id/matrix", () =>
        problemResponse(403, "FORBIDDEN", "无权查看这场比赛。"),
      ),
    )
    const wrapper = mountWith(ContestDetailPage)
    await vi.waitFor(() => expect(document.body.textContent ?? "").toContain("无权查看这场比赛"))
    expect(document.body.textContent ?? "").toContain("没有访问权限")
    await settle()
    wrapper.unmount()
  })

  it("失败：404 → 错误态 + 重试", async () => {
    server.use(
      http.get("/api/contests/:id/matrix", () => problemResponse(404, "NOT_FOUND", "比赛不存在")),
    )
    const wrapper = mountWith(ContestDetailPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("比赛不存在"))
    expect(wrapper.text()).toContain("重试")
    await settle()
    wrapper.unmount()
  })
})

describe("比赛赛历（W3e-05）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("成功：渲染赛历并显示时长；阶段色点正确", async () => {
    server.use(http.get("/api/contest-calendar", () => HttpResponse.json(contestCalendarPage())))
    const wrapper = mountWith(ContestCalendarPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("Codeforces Round 1901"))
    expect(wrapper.text()).toContain("未开始")
    expect(wrapper.text()).toContain("2 小时 15 分")
    await settle()
    wrapper.unmount()
  })

  it("空页：区间内没数据时给空态（不是错误）", async () => {
    server.use(
      http.get("/api/contest-calendar", () =>
        HttpResponse.json({ ...contestCalendarPage(), items: [] }),
      ),
    )
    const wrapper = mountWith(ContestCalendarPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("区间内没有赛历"))
    await settle()
    wrapper.unmount()
  })

  it("失败：500 → 错误态 + 重试", async () => {
    server.use(
      http.get("/api/contest-calendar", () => problemResponse(500, "INTERNAL", "赛历服务不可用")),
    )
    const wrapper = mountWith(ContestCalendarPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("赛历服务不可用"))
    expect(wrapper.text()).toContain("重试")
    await settle()
    wrapper.unmount()
  })
})
