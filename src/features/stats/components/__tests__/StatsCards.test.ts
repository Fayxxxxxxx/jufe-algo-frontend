/**
 * W6-06：统计三卡（战报/平台/热力图）的 null 语义与状态切换。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import StatsSummaryCard from "../StatsSummaryCard.vue"
import PlatformStatsCard from "../PlatformStatsCard.vue"
import StatsHeatmapCard from "../StatsHeatmapCard.vue"
import { HEATMAP, PLATFORM_STATS, USER_STATISTICS } from "@/test/msw/handlers"

describe("统计战报卡（W6-06）", () => {
  it("CAREER：生涯 AC/提交来自接口，并明确说明力扣仅生涯汇总", () => {
    const wrapper = mount(StatsSummaryCard, { props: { statistics: USER_STATISTICS as never } })
    expect(wrapper.find("[data-testid='stat-career-ac']").text()).toBe("420")
    expect(wrapper.find("[data-testid='stat-period-submits']").text()).toBe("900")
    expect(wrapper.find("[data-testid='availability-note']").text()).toContain("力扣仅生涯汇总")
    wrapper.unmount()
  })

  it("非生涯周期显示周期 AC；数据缺失给「—」而不是 0", () => {
    const wrapper = mount(StatsSummaryCard, {
      props: {
        statistics: {
          ...USER_STATISTICS,
          period: "WEEK",
          period_ac: null,
          period_submits: null,
        } as never,
      },
    })
    expect(wrapper.text()).toContain("本周 AC")
    expect(wrapper.findAll("[data-testid='stat-period-ac']")[0]!.text()).toBe("—")
    expect(wrapper.find("[data-testid='stat-period-submits']").text()).toBe("—")
    wrapper.unmount()
  })

  it("加载中/空/错误三态", async () => {
    const loading = mount(StatsSummaryCard, { props: { statistics: null, loading: true } })
    expect(loading.text()).toContain("正在统计")
    loading.unmount()

    const empty = mount(StatsSummaryCard, { props: { statistics: null } })
    expect(empty.text()).toContain("还没有统计数据")
    empty.unmount()

    const failed = mount(StatsSummaryCard, {
      props: { statistics: null, errorText: "统计服务暂时不可用" },
    })
    expect(failed.text()).toContain("统计服务暂时不可用")
    const retry = failed.findAll("button").find((button) => button.text().includes("重试"))
    await retry!.trigger("click")
    expect(failed.emitted("retry")).toHaveLength(1)
    failed.unmount()
  })
})

describe("平台维度卡（W6-06）", () => {
  it("四列（平台/绑定/AC/提交）：力扣提交「仅汇总」，AC 仍有值；绝不出现 0 兜底", () => {
    const wrapper = mount(PlatformStatsCard, {
      props: { platforms: PLATFORM_STATS as never },
    })
    expect(wrapper.findAll("th").map((th) => th.text())).toEqual(["平台", "绑定", "AC", "提交"])
    const rows = wrapper.findAll("tbody tr")
    const lc = rows.find((row) => row.text().includes("力扣"))
    expect(lc).toBeTruthy()
    const cells = lc!.findAll("td").map((cell) => cell.text())
    expect(cells).toContain("120")
    expect(cells.filter((text) => text === "仅汇总")).toHaveLength(1)
    expect(cells).not.toContain("0")
    expect(wrapper.text()).not.toContain("力扣只有生涯汇总")
    expect(wrapper.text()).not.toContain("每日明细")
    wrapper.unmount()
  })

  it("未绑定平台显示「—」，不用 0 或「仅汇总」冒充", () => {
    const unbound = {
      ...PLATFORM_STATS.items[1],
      bound: false,
      total_ac: null,
      total_submits: null,
      submit_history_available: false,
      daily_ac_available: false,
      updated_at: null,
    }
    const wrapper = mount(PlatformStatsCard, {
      props: { platforms: { items: [unbound] } as never },
    })
    const cells = wrapper
      .findAll("tbody tr")[0]!
      .findAll("td")
      .map((cell) => cell.text())
    expect(cells).toContain("—")
    expect(cells).not.toContain("仅汇总")
    expect(cells).not.toContain("0")
    wrapper.unmount()
  })

  it("加载中显示占位；空列表给「还没有绑定账号」+ 可点的「去绑定 OJ」", async () => {
    const loading = mount(PlatformStatsCard, { props: { platforms: null, loading: true } })
    expect(loading.text()).toContain("正在读取平台统计")
    loading.unmount()

    const empty = mount(PlatformStatsCard, {
      props: { platforms: { items: [] } as never },
    })
    expect(empty.text()).toContain("还没有绑定账号")
    const bind = empty.findAll("button").find((button) => button.text().includes("去绑定 OJ"))
    expect(bind).toBeTruthy()
    await bind!.trigger("click")
    expect(empty.emitted("bind")).toHaveLength(1)
    empty.unmount()
  })
})

describe("热力图卡（W6-06）", () => {
  it("AC 明细不可得时给出「仅汇总」说明，并可按模式切换派发事件", async () => {
    const wrapper = mount(StatsHeatmapCard, {
      props: { heatmap: HEATMAP as never, mode: "SUBMIT" },
    })
    expect(wrapper.find("[data-testid='heatmap-aggregate-note']").text()).toContain("仅汇总")
    await wrapper.find("[data-testid='heatmap-mode-ac']").trigger("click")
    expect(wrapper.emitted("mode")?.[0]).toEqual(["AC"])
    await wrapper.find("[data-testid='heatmap-mode-submit']").trigger("click")
    expect(wrapper.emitted("mode")?.[1]).toEqual(["SUBMIT"])
    wrapper.unmount()
  })

  it("没有热力图数据给空态；错误态可重试", async () => {
    const empty = mount(StatsHeatmapCard, { props: { heatmap: null } })
    expect(empty.text()).toContain("没有热力图数据")
    empty.unmount()

    const failed = mount(StatsHeatmapCard, {
      props: { heatmap: null, errorText: "热力图服务不可用" },
    })
    expect(failed.text()).toContain("热力图加载失败")
    const retry = failed.findAll("button").find((button) => button.text().includes("重试"))
    await retry!.trigger("click")
    expect(failed.emitted("retry")).toHaveLength(1)
    failed.unmount()
  })
})
