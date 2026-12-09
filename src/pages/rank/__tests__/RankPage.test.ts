/**
 * W3e-04：排行榜页（成功 / 失败 / 校验 / 非法游标恢复）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import RankPage from "@/pages/rank/RankPage.vue"
import { problemResponse, rankingsPage } from "@/test/msw/handlers"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({
      push: vi.fn(),
      replace: vi.fn(),
      currentRoute: { value: { name: "Rank" } },
    }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const mountPage = () =>
  mount(RankPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { template: "<a><slot /></a>" },
      },
    },
  })

const settle = async (): Promise<void> => {
  for (let i = 0; i < 8; i++) await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 20))
}

describe("排行榜页（W3e-04）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("成功：渲染名次/分数，week_score 缺失显示「—」而不是 0", async () => {
    server.use(http.get("/api/rankings", () => HttpResponse.json(rankingsPage(true))))
    const wrapper = mountPage()
    expect(wrapper.get("nav.breadcrumb h1").text()).toBe("排行榜")
    // 面包屑即标题：同一文案只出现一次，没有独立标题 / 副标题区块
    expect(wrapper.text().split("排行榜").length - 1).toBe(1)
    expect(wrapper.find('[data-testid="page-title"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="page-subtitle"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain("scope/周期")
    await vi.waitFor(() => expect(wrapper.text()).toContain("张三"))
    expect(wrapper.text()).toContain("420")
    // 第二条 week_score=null
    const rows = wrapper.findAll("tbody tr")
    const second = rows.find((row) => row.text().includes("李四"))
    expect(second).toBeTruthy()
    expect(second!.text()).toContain("—")
    expect(second!.text()).not.toMatch(/(^|\s)0(\s|$)/)
    await settle()
    wrapper.unmount()
  })

  it("翻页用 cursor：点下一页时请求带 cursor，且按钮状态由 next 决定", async () => {
    const queries: string[] = []
    server.use(
      http.get("/api/rankings", ({ request }) => {
        const url = new URL(request.url)
        queries.push(url.search)
        // 第二页：next=null（末页）
        return HttpResponse.json(rankingsPage(!url.searchParams.get("cursor")))
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("张三"))
    const buttons = wrapper.findAll("nav[aria-label='游标分页'] button")
    expect(buttons.length).toBe(2)
    // 第一页：上一页禁用
    expect(buttons[0]!.attributes("disabled")).toBeDefined()
    await buttons[1]!.trigger("click")
    await vi.waitFor(() => expect(queries.some((q) => q.includes("cursor="))).toBe(true))
    expect(queries[0]).not.toContain("cursor=")
    await settle()
    wrapper.unmount()
  })

  it("非法游标 400：给人话 + 「回到第一页重试」，且不静默失败", async () => {
    let calls = 0
    server.use(
      http.get("/api/rankings", ({ request }) => {
        calls += 1
        const cursor = new URL(request.url).searchParams.get("cursor")
        if (cursor) return problemResponse(400, "INVALID_ARGUMENT", "游标无效或已过期。")
        return HttpResponse.json(rankingsPage(true))
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("张三"))
    const buttons = wrapper.findAll("nav[aria-label='游标分页'] button")
    await buttons[1]!.trigger("click")
    await vi.waitFor(() => expect(document.body.textContent ?? "").toContain("翻页游标已失效"))
    expect(document.querySelector('[data-testid="cursor-error"]')).toBeTruthy()
    // 重试按钮存在且能回到第一页
    ;(document.querySelector('[data-testid="cursor-retry"]') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(document.body.textContent ?? "").toContain("张三"))
    expect(calls).toBeGreaterThanOrEqual(3)
    await settle()
    wrapper.unmount()
  })

  it("校验：切到 CLASS 范围会带 scope=CLASS（缺 scope_id 时由后端 400，页面展示人话）", async () => {
    const queries: string[] = []
    server.use(
      http.get("/api/rankings", ({ request }) => {
        const url = new URL(request.url)
        queries.push(url.search)
        if (url.searchParams.get("scope") === "CLASS") {
          return problemResponse(400, "INVALID_ARGUMENT", "scope=CLASS 时必须提供 scope_id。")
        }
        return HttpResponse.json(rankingsPage(false))
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(queries.length).toBeGreaterThan(0))
    const scopeSelect = wrapper.find('[data-testid="rank-scope"]')
    await scopeSelect.setValue("CLASS")
    await vi.waitFor(() => expect(queries.some((q) => q.includes("scope=CLASS"))).toBe(true))
    await vi.waitFor(() =>
      expect(document.body.textContent ?? "").toContain("scope=CLASS 时必须提供 scope_id"),
    )
    await settle()
    wrapper.unmount()
  })

  it("失败：500 → 错误态 + 重试按钮", async () => {
    server.use(
      http.get("/api/rankings", () => problemResponse(500, "INTERNAL", "榜单服务暂时不可用")),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("榜单服务暂时不可用"))
    expect(wrapper.text()).toContain("重试")
    await settle()
    wrapper.unmount()
  })
})
