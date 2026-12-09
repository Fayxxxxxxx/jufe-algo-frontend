/**
 * W3e-03：首页统计块（成功 / 失败 / 力扣「仅汇总」语义锁定）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import HomePage from "@/pages/home/HomePage.vue"
import { HEATMAP, PLATFORM_STATS, USER_STATISTICS, problemResponse } from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({
      push: vi.fn(),
      replace: vi.fn(),
      currentRoute: { value: { name: "Home" } },
    }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const mountPage = () =>
  mount(HomePage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { template: "<a><slot /></a>" },
      },
    },
  })

const seed = () => {
  const auth = useAuthStore()
  auth.setSession({
    user: {
      id: "01930000-0000-7000-8000-000000000101",
      username: "s20230001",
      name: "张三",
      role: "STUDENT",
      student_id: "2202506853",
      avatar_url: "",
    },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

const settle = async (): Promise<void> => {
  for (let i = 0; i < 8; i++) await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 30))
}

describe("首页统计块（W3e-03）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("成功：生涯 AC / 本期 AC / 提交 与热力图都渲染", async () => {
    seed()
    server.use(
      http.get("/api/users/:id/statistics", () => HttpResponse.json(USER_STATISTICS)),
      http.get("/api/users/:id/statistics/heatmap", () => HttpResponse.json(HEATMAP)),
      http.get("/api/users/:id/statistics/platforms", () => HttpResponse.json(PLATFORM_STATS)),
    )
    const wrapper = mountPage()
    expect(wrapper.get("nav.breadcrumb h1").text()).toBe("主页")
    // 面包屑即标题：同一文案只出现一次，且不再有独立标题 / 副标题区块
    expect(wrapper.text().split("主页").length - 1).toBe(1)
    expect(wrapper.find('[data-testid="page-title"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="page-subtitle"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain("今天也来刷两题吧")
    expect(wrapper.text()).not.toContain("OJD")
    await vi.waitFor(() => expect(wrapper.text()).toContain("生涯 AC"))
    const career = wrapper.find('[data-testid="stat-career-ac"]')
    expect(career.exists()).toBe(true)
    expect(career.text()).toBe("420")
    expect(wrapper.find('[data-testid="stat-period-submits"]').text()).toBe("900")
    await vi.waitFor(() => expect(wrapper.text()).toContain("近 365 天热力图"))
    await settle()
    wrapper.unmount()
  })

  it("力扣「无流水」显示「仅汇总」，绝不渲染成 0（关键断言）", async () => {
    seed()
    server.use(
      http.get("/api/users/:id/statistics", () => HttpResponse.json(USER_STATISTICS)),
      http.get("/api/users/:id/statistics/heatmap", () => HttpResponse.json(HEATMAP)),
      http.get("/api/users/:id/statistics/platforms", () => HttpResponse.json(PLATFORM_STATS)),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="platform-submit"]').length).toBeGreaterThan(0),
    )

    // 力扣行的提交列必须是「仅汇总」
    const submits = wrapper.findAll('[data-testid="platform-submit"]').map((cell) => cell.text())
    expect(submits).toContain("仅汇总")

    // 关键：找力扣那一行，断言它没有把 null 显示成 0
    const rows = wrapper.findAll("tbody tr")
    const leetcodeRow = rows.find((row) => row.text().includes("力扣"))
    expect(leetcodeRow).toBeTruthy()
    const cells = leetcodeRow!.findAll("td").map((cell) => cell.text())
    expect(cells).toContain("仅汇总")
    expect(cells).not.toContain("0")
    expect(leetcodeRow!.text()).not.toMatch(/\b0\b/)

    // 汇总卡也给了「仅生涯汇总」说明
    expect(wrapper.text()).toContain("仅生涯汇总")
    expect(wrapper.text()).toContain("时间窗与每日明细不含")
    await settle()
    wrapper.unmount()
  })

  it("失败：统计接口 500 → 错误态 + 可重试，其它块不受影响", async () => {
    seed()
    server.use(
      http.get("/api/users/:id/statistics", () =>
        problemResponse(500, "INTERNAL", "统计服务暂时不可用"),
      ),
      http.get("/api/users/:id/statistics/heatmap", () => HttpResponse.json(HEATMAP)),
      http.get("/api/users/:id/statistics/platforms", () => HttpResponse.json(PLATFORM_STATS)),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("统计服务暂时不可用"))
    expect(wrapper.text()).toContain("重试")
    // 平台卡照常渲染
    await vi.waitFor(() => expect(wrapper.text()).toContain("力扣"))
    await settle()
    wrapper.unmount()
  })

  it("失败：热力图 ac_detail 不可用时给出「仅汇总」提示", async () => {
    seed()
    server.use(
      http.get("/api/users/:id/statistics", () => HttpResponse.json(USER_STATISTICS)),
      http.get("/api/users/:id/statistics/heatmap", () => HttpResponse.json(HEATMAP)),
      http.get("/api/users/:id/statistics/platforms", () => HttpResponse.json(PLATFORM_STATS)),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="heatmap-aggregate-note"]').exists()).toBe(true),
    )
    expect(wrapper.text()).toContain("仅汇总")
    await settle()
    wrapper.unmount()
  })
})
