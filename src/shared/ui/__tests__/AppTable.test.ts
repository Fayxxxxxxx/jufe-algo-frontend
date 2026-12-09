/**
 * W6-06：AppTable 单元格口径（null/对象/自定义插槽/内嵌五态/重试）。
 * 断言用户可见文本与事件，不断言内部实现。
 */
import { describe, expect, it, vi } from "vitest"
import { h } from "vue"
import { mount } from "@vue/test-utils"
import AppTable from "@/shared/ui/AppTable.vue"

const COLUMNS = [
  { key: "name", title: "姓名" },
  { key: "ac", title: "AC", align: "right" as const },
]

describe("AppTable（W6-06）", () => {
  it("null/undefined 渲染成「—」，对象按 JSON 展开（不出现 null/undefined 字面量）", () => {
    const wrapper = mount(AppTable, {
      props: {
        columns: COLUMNS,
        rows: [
          { name: null, ac: undefined },
          { name: { solved: 3 }, ac: 10 },
        ],
      },
    })
    const cells = wrapper.findAll("tbody tr").map((row) => row.findAll("td").map((c) => c.text()))
    expect(cells[0]).toEqual(["—", "—"])
    expect(cells[1]?.[0]).toBe('{"solved":3}')
    expect(wrapper.text()).not.toContain("null")
    expect(wrapper.text()).not.toContain("undefined")
  })

  it("cell-<key> 插槽接管渲染（自定义内容优先于默认文本）", () => {
    const wrapper = mount(AppTable, {
      props: { columns: COLUMNS, rows: [{ name: "张三", ac: 100 }] },
      slots: {
        "cell-name": (params: { row: Record<string, unknown> }) =>
          h("strong", { class: "custom-name" }, String(params.row.name) + "同学"),
      },
    })
    expect(wrapper.find("strong.custom-name").text()).toBe("张三同学")
    // 未提供插槽的列仍走默认格式化
    expect(wrapper.findAll("tbody td")[1]?.text()).toBe("100")
  })

  it("error 态在表内显示错误条，点重试派发 retry（不是整页 Toast）", async () => {
    const wrapper = mount(AppTable, {
      props: { columns: COLUMNS, rows: [], error: "统计服务暂时不可用" },
    })
    expect(wrapper.text()).toContain("加载失败")
    expect(wrapper.text()).toContain("统计服务暂时不可用")
    const retry = wrapper.findAll("button").find((button) => button.text().includes("重试"))
    expect(retry).toBeTruthy()
    await retry!.trigger("click")
    expect(wrapper.emitted("retry")).toHaveLength(1)
  })

  it("loading 优先于 rows：加载中不渲染数据行；空行给默认空态", () => {
    const loading = mount(AppTable, {
      props: { columns: COLUMNS, rows: [{ name: "张三", ac: 1 }], loading: true },
    })
    expect(loading.text()).toContain("加载中")
    expect(loading.text()).not.toContain("张三")

    const empty = mount(AppTable, { props: { columns: COLUMNS, rows: [] } })
    expect(empty.text()).toContain("暂无数据")
    expect(empty.findAll("tbody tr")).toHaveLength(1)
  })

  it("默认空态保持 compact：只给标题，不渲染动作区", () => {
    const wrapper = mount(AppTable, {
      props: { columns: COLUMNS, rows: [], emptyTitle: "还没有数据" },
    })
    expect(wrapper.text()).toContain("还没有数据")
    expect(wrapper.find(".empty").classes()).toContain("compact")
    expect(wrapper.find(".act").exists()).toBe(false)
  })

  it("#empty 插槽：渲染非紧凑空态，标题/说明保留，动作区放调用方按钮", async () => {
    const onCreate = vi.fn()
    const wrapper = mount(AppTable, {
      props: {
        columns: COLUMNS,
        rows: [],
        emptyTitle: "还没有团队",
        emptyDescription: "换个关键词试试，或创建一个新团队",
      },
      slots: {
        empty: () => h("button", { class: "empty-cta", onClick: onCreate }, "创建团队"),
      },
    })
    expect(wrapper.find(".empty").classes()).not.toContain("compact")
    expect(wrapper.text()).toContain("还没有团队")
    expect(wrapper.text()).toContain("换个关键词试试")
    await wrapper.find("button.empty-cta").trigger("click")
    expect(onCreate).toHaveBeenCalledTimes(1)
  })
})
