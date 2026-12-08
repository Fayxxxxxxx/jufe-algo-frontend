/**
 * 壳导航未读徽标（W5-10）：0 不显示 / 1..99 原值 / 超过 99 显示 "99+"。
 */
import { describe, expect, it } from "vitest"
import { formatUnreadBadge } from "@/app/nav"

describe("侧栏未读徽标", () => {
  it("没有未读时不显示", () => {
    expect(formatUnreadBadge(0)).toBe("")
    expect(formatUnreadBadge(-1)).toBe("")
    expect(formatUnreadBadge(Number.NaN)).toBe("")
  })

  it("1..99 按原值显示", () => {
    expect(formatUnreadBadge(1)).toBe("1")
    expect(formatUnreadBadge(42)).toBe("42")
    expect(formatUnreadBadge(99)).toBe("99")
  })

  it("超过 99 统一显示 99+", () => {
    expect(formatUnreadBadge(100)).toBe("99+")
    expect(formatUnreadBadge(1234)).toBe("99+")
  })
})
