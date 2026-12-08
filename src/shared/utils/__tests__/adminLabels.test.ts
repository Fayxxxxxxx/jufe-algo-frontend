import { describe, expect, it } from "vitest"
import {
  classStatusText,
  classTypeText,
  rosterChangeText,
  rosterKindText,
  rosterStatusText,
  rosterStatusTone,
  statusText,
  statusTone,
} from "../adminLabels"

describe("后台枚举文案（W2-18）", () => {
  it("用户状态", () => {
    expect(statusText("ACTIVE")).toBe("正常")
    expect(statusText("DISABLED")).toBe("已禁用")
    expect(statusText("WHATEVER")).toBe("WHATEVER")
    expect(statusTone("ACTIVE")).toBe("ok")
    expect(statusTone("DISABLED")).toBe("bad")
    expect(statusTone("LEFT")).toBe("wait")
    expect(statusTone(undefined)).toBe("none")
  })

  it("班级类型/状态", () => {
    expect(classTypeText("ADMIN")).toBe("行政班")
    expect(classTypeText("ELECTIVE")).toBe("选班班")
    expect(classStatusText("ACTIVE")).toBe("在用")
    expect(classStatusText("ARCHIVED")).toBe("已归档")
  })

  it("名单类型/批次状态/变更类型", () => {
    expect(rosterKindText("ADMIN")).toBe("行政班名单")
    expect(rosterStatusText("PREVIEWED")).toBe("待确认")
    expect(rosterStatusText("COMMITTED")).toBe("已导入")
    expect(rosterStatusTone("FAILED")).toBe("bad")
    expect(rosterStatusTone("COMMITTED")).toBe("ok")
    expect(rosterChangeText("ADDED")).toBe("新增")
    expect(rosterChangeText("UPDATED")).toBe("变更")
    expect(rosterChangeText("UNCHANGED")).toBe("未变")
  })
})
