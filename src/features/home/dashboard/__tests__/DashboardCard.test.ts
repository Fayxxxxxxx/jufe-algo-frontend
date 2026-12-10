/**
 * 首页仪表盘卡：加载 / 失败 / 空态 / 有数据。
 *
 * 后端契约提供 career_ac / period_ac / period_submits / period_ac_rate；
 * AC 率按后端 ratio 格式化，缺失（分母 0 → null）显示「—」，不在前端二次计算。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse } from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"
import DashboardCard from "../DashboardCard.vue"

const USER_ID = "01930000-0000-7000-8000-000000000101"

const seed = (): void => {
  useAuthStore().setSession({
    user: {
      id: USER_ID,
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

const statistics = (
  period: string,
  periodAc: number,
  careerAc: number,
  periodSubmits: number | null = 12,
  periodAcRate: number | null = 0.5,
) => ({
  user_id: USER_ID,
  period,
  career_ac: careerAc,
  period_ac: periodAc,
  period_submits: periodSubmits,
  period_ac_rate: periodAcRate,
  availability: {
    submit_history_available: true,
    ac_detail_available: false,
    excluded_platforms: ["LEETCODE"],
  },
})

const useStatistics = (
  resolve: (period: string) => {
    periodAc: number
    careerAc: number
    periodSubmits?: number | null
    periodAcRate?: number | null
  },
) => {
  const periods: string[] = []
  const handler = http.get("/api/users/:id/statistics", ({ request }) => {
    const period = new URL(request.url).searchParams.get("period") ?? "CAREER"
    periods.push(period)
    const value = resolve(period)
    return HttpResponse.json(
      statistics(period, value.periodAc, value.careerAc, value.periodSubmits, value.periodAcRate),
    )
  })
  return { handler, periods }
}

describe("首页仪表盘卡", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("加载中显示加载态", async () => {
    seed()
    const { handler } = useStatistics(() => ({ periodAc: 3, careerAc: 420 }))
    server.use(handler)
    const wrapper = mount(DashboardCard)
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(true)
    // 等请求落地再卸载，避免未完成的请求串到下一个用例的 handler
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='dashboard-today-ac']").exists()).toBe(true),
    )
    wrapper.unmount()
  })

  it("有数据：今日 / 本周 / 生涯 / 本周提交 / 本周 AC 率全部来自后端字段", async () => {
    seed()
    const { handler, periods } = useStatistics((period) =>
      period === "TODAY"
        ? { periodAc: 3, careerAc: 420, periodSubmits: 12, periodAcRate: 0.25 }
        : { periodAc: 9, careerAc: 420, periodSubmits: 7, periodAcRate: 0.5 },
    )
    server.use(handler)
    const wrapper = mount(DashboardCard)
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='dashboard-career-ac']").exists()).toBe(true),
    )
    expect(wrapper.find("[data-testid='dashboard-today-ac']").text()).toBe("3")
    expect(wrapper.find("[data-testid='dashboard-week-ac']").text()).toBe("9")
    // 本周提交取 WEEK 响应（7），不能用 TODAY 响应的 12，也不额外发请求
    expect(wrapper.find("[data-testid='dashboard-week-submits']").text()).toBe("7")
    expect(wrapper.find("[data-testid='dashboard-career-ac']").text()).toBe("420")
    // AC 率取 WEEK 的 period_ac_rate（0.5），前端只格式化
    expect(wrapper.find("[data-testid='dashboard-week-rate']").text()).toBe("50.0%")
    expect(periods.sort()).toEqual(["TODAY", "WEEK"])
    expect(wrapper.text()).toContain("不含这些平台")
    expect(wrapper.text()).not.toContain("较上周")
    wrapper.unmount()
  })

  it("本周提交缺失时显示「—」，不当 0", async () => {
    seed()
    const { handler } = useStatistics((period) =>
      period === "TODAY"
        ? { periodAc: 3, careerAc: 420, periodSubmits: 12 }
        : { periodAc: 9, careerAc: 420, periodSubmits: null },
    )
    server.use(handler)
    const wrapper = mount(DashboardCard)
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='dashboard-week-submits']").exists()).toBe(true),
    )
    expect(wrapper.find("[data-testid='dashboard-week-submits']").text()).toBe("—")
    expect(wrapper.find("[data-testid='dashboard-week-submits']").text()).not.toBe("0")
    wrapper.unmount()
  })

  it("AC 率缺失（0 分母 → null）显示「—」，不当 0", async () => {
    seed()
    const { handler } = useStatistics((period) =>
      period === "TODAY"
        ? { periodAc: 3, careerAc: 420, periodSubmits: 12, periodAcRate: 0.25 }
        : { periodAc: 9, careerAc: 420, periodSubmits: null, periodAcRate: null },
    )
    server.use(handler)
    const wrapper = mount(DashboardCard)
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='dashboard-week-rate']").exists()).toBe(true),
    )
    expect(wrapper.find("[data-testid='dashboard-week-rate']").text()).toBe("—")
    expect(wrapper.find("[data-testid='dashboard-week-rate']").text()).not.toBe("0.0%")
    wrapper.unmount()
  })

  it("AC 率是真实 0 时显示 0.0%，不并入缺失", async () => {
    seed()
    const { handler } = useStatistics((period) =>
      period === "TODAY"
        ? { periodAc: 3, careerAc: 420, periodSubmits: 12, periodAcRate: 0.25 }
        : { periodAc: 9, careerAc: 420, periodSubmits: 7, periodAcRate: 0 },
    )
    server.use(handler)
    const wrapper = mount(DashboardCard)
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='dashboard-week-rate']").exists()).toBe(true),
    )
    expect(wrapper.find("[data-testid='dashboard-week-rate']").text()).toBe("0.0%")
    wrapper.unmount()
  })

  it("失败：错误条可重试，重试后恢复数据", async () => {
    seed()
    let calls = 0
    server.use(
      http.get("/api/users/:id/statistics", () => {
        calls += 1
        if (calls === 1) return problemResponse(500, "INTERNAL", "统计服务暂时不可用")
        return HttpResponse.json(statistics("TODAY", 3, 420))
      }),
    )
    const wrapper = mount(DashboardCard)
    await vi.waitFor(() => expect(wrapper.text()).toContain("统计服务暂时不可用"))
    const retry = wrapper.find('[data-testid="error-retry"]')
    expect(retry).toBeTruthy()
    await retry!.trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='dashboard-today-ac']").exists()).toBe(true),
    )
    expect(calls).toBeGreaterThanOrEqual(3)
    wrapper.unmount()
  })

  it("空态：三个 AC 与本周提交都是 0 时给「还没有刷题数据」", async () => {
    seed()
    const { handler } = useStatistics(() => ({ periodAc: 0, careerAc: 0, periodSubmits: 0 }))
    server.use(handler)
    const wrapper = mount(DashboardCard)
    await vi.waitFor(() => expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true))
    expect(wrapper.find("[data-testid='home-dashboard-metrics']").exists()).toBe(false)
    wrapper.unmount()
  })
})
