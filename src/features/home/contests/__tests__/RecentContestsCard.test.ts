/**
 * 首页「近期比赛」卡：加载 / 失败 / 空态 / 有数据。
 * 最多 3 场；空态给「还没有比赛记录」+「查看赛历」。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse } from "@/test/msw/handlers"
import RecentContestsCard from "../RecentContestsCard.vue"

const { push } = vi.hoisted(() => ({ push: vi.fn() }))

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return { ...actual, useRouter: () => ({ push }) }
})

const contest = (index: number, name: string) => ({
  id: "01930000-0000-7000-8000-000000002" + String(100 + index),
  platform: "CODEFORCES",
  external_contest_id: String(1900 + index),
  name,
  url: "https://codeforces.com/contest/1900",
  start_at: "2026-12-0" + String(index) + "T12:00:00Z",
  end_at: "2026-12-08T14:15:00Z",
  phase: "FINISHED",
  total_count: 6,
  rank: 12,
  ac_count: 3,
  official_rank_available: true,
})

const page = (items: Record<string, unknown>[], limit = 3) => ({
  items,
  self: "/api/contests?limit=" + String(limit),
  first: "/api/contests?limit=" + String(limit),
  prev: null,
  next: null,
  last: "/api/contests?limit=" + String(limit),
})

const stubs = {
  RouterLink: { props: ["to"], template: '<a :href="String(to)" v-bind="$attrs"><slot /></a>' },
}

describe("首页近期比赛卡", () => {
  beforeEach(() => {
    push.mockClear()
  })

  it("加载中显示加载态", async () => {
    server.use(http.get("/api/contests", () => HttpResponse.json(page([]))))
    const wrapper = mount(RecentContestsCard, { global: { stubs } })
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(true)
    // 等请求落地再卸载，避免未完成的请求串到下一个用例的 handler
    await vi.waitFor(() => expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true))
    wrapper.unmount()
  })

  it("有数据：最多 3 场，limit=3，点击进站内榜", async () => {
    const requests: string[] = []
    server.use(
      http.get("/api/contests", ({ request }) => {
        requests.push(request.url)
        return HttpResponse.json(
          page([contest(1, "第一场"), contest(2, "第二场"), contest(3, "第三场")]),
        )
      }),
    )
    const wrapper = mount(RecentContestsCard, { global: { stubs } })
    await vi.waitFor(() =>
      expect(wrapper.findAll("[data-testid='home-contest-row']").length).toBe(3),
    )
    expect(wrapper.text()).toContain("第一场")
    expect(wrapper.text()).toContain("已结束")
    expect(wrapper.find('a[href="/contests/01930000-0000-7000-8000-000000002101"]').exists()).toBe(
      true,
    )
    expect(new URL(requests[0]!).searchParams.get("limit")).toBe("3")
    wrapper.unmount()
  })

  it("空态：还没有比赛记录 + 查看赛历跳 /contest-calendar", async () => {
    server.use(http.get("/api/contests", () => HttpResponse.json(page([]))))
    const wrapper = mount(RecentContestsCard, { global: { stubs } })
    await vi.waitFor(() => expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true))
    const calendar = wrapper.find("[data-testid='home-contests-calendar']")
    expect(calendar.exists()).toBe(true)
    await calendar.trigger("click")
    expect(push).toHaveBeenCalledWith("/contest-calendar")
    wrapper.unmount()
  })

  it("失败：错误条可重试", async () => {
    let calls = 0
    server.use(
      http.get("/api/contests", () => {
        calls += 1
        if (calls === 1) return problemResponse(500, "INTERNAL", "比赛服务暂时不可用")
        return HttpResponse.json(page([contest(1, "恢复后的比赛")]))
      }),
    )
    const wrapper = mount(RecentContestsCard, { global: { stubs } })
    await vi.waitFor(() => expect(wrapper.text()).toContain("比赛服务暂时不可用"))
    const retry = wrapper.find('[data-testid="error-retry"]')
    await retry.trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain("恢复后的比赛"))
    expect(calls).toBe(2)
    wrapper.unmount()
  })
})
