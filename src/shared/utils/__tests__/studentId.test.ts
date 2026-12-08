import { describe, expect, it } from "vitest"
import { normalizeStudentId10, studentId10From7 } from "../studentId"

describe("学号归一（W2-13 契约：7 位 → 10 位）", () => {
  it("7 位按 0YYXXXX -> 22YYY0XXXX 归一", () => {
    expect(studentId10From7("0256853")).toBe("2202506853")
    expect(normalizeStudentId10("0256853")).toEqual({
      studentId10: "2202506853",
      error: "",
    })
    expect(normalizeStudentId10(" 0256853 ")).toEqual({
      studentId10: "2202506853",
      error: "",
    })
  })

  it("10 位合法格式原样通过", () => {
    expect(normalizeStudentId10("2202506853")).toEqual({
      studentId10: "2202506853",
      error: "",
    })
  })

  it("非法：空串 / 非数字 / 位数不对 / 前缀或分隔位不符", () => {
    expect(normalizeStudentId10("").error).toBe("学号不能为空")
    expect(normalizeStudentId10("02568a3").error).toBe("学号只能包含数字")
    expect(normalizeStudentId10("123").error).toBe("学号必须是 7 位或 10 位数字")
    expect(normalizeStudentId10("2102506853").error).toBe("10 位学号必须以 22 开头")
    expect(normalizeStudentId10("2202556853").error).toBe("10 位学号第 6 位必须是 0")
  })
})
