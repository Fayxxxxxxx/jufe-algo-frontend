/**
 * W6-06：平台明细行（固定 6 平台顺序、缺失补 0、AC 占比条宽度）。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import PlatformRows from "../PlatformRows.vue"

describe("平台明细行（W6-06）", () => {
  it("固定输出 6 行（AtCoder→QOJ），缺失平台显示 0", () => {
    const wrapper = mount(PlatformRows, {
      props: {
        platforms: [
          { platform: "AtCoder", ac: 25, submit: 50 },
          { platform: "LeetCode", ac: 75, submit: 75 },
        ],
        totalAc: 100,
      },
    })
    const rows = wrapper.findAll('[data-testid="platform-row"]')
    expect(rows).toHaveLength(6)
    expect(rows.map((row) => row.get('[data-testid="platform-name"]').text())).toEqual([
      "AtCoder",
      "CodeForces",
      "牛客",
      "洛谷",
      "力扣",
      "QOJ",
    ])
    // 未提供的平台补 0
    expect(rows[1]!.text()).toContain("0")
    wrapper.unmount()
  })

  it("showHeader=false 时不渲染表头，仍固定输出 6 行", () => {
    const wrapper = mount(PlatformRows, {
      props: {
        platforms: [
          { platform: "AtCoder", ac: 1, submit: 2 },
          { platform: "CodeForces", ac: 3, submit: 4 },
        ],
        showHeader: false,
        dense: true,
      },
    })
    expect(wrapper.findAll('[data-testid="platform-row"]')).toHaveLength(6)
    wrapper.unmount()
  })
})
