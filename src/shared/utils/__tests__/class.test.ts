import { describe, expect, it } from "vitest"
import { CLASS_EMPTY_TEXT, displayClass } from "../class"

describe("班级引用展示", () => {
  it("有班级显示名称，null/缺名统一「暂无信息」", () => {
    expect(displayClass({ id: "c1", name: "软件工程251" })).toBe("软件工程251")
    expect(displayClass(null)).toBe(CLASS_EMPTY_TEXT)
    expect(displayClass(undefined)).toBe(CLASS_EMPTY_TEXT)
    expect(displayClass({ id: "c1", name: "  " })).toBe(CLASS_EMPTY_TEXT)
  })
})
