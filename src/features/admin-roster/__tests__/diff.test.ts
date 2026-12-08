import { describe, expect, it } from "vitest"
import { parseRosterDiff } from "../diff"
import { ROSTER_BATCH } from "@/test/msw/handlers"

describe("名单 diff 快照投影（W2-18）", () => {
  it("解析后端 DiffSummary（Go 原名 row 字段也兼容）", () => {
    const view = parseRosterDiff(ROSTER_BATCH.diff)
    expect(view.total).toBe(3)
    expect(view.added).toBe(2)
    expect(view.updated).toBe(1)
    expect(view.rows).toHaveLength(2)
    expect(view.rows[0]).toMatchObject({
      change: "ADDED",
      studentId: "2202506853",
      name: "张三",
      className: "2202 班",
    })
  })

  it("快照缺失/非法时给空视图（不抛异常）", () => {
    for (const raw of [null, undefined, {}, "oops", 42, []]) {
      const view = parseRosterDiff(raw)
      expect(view.rows).toEqual([])
      expect(view.total).toBe(0)
    }
  })

  it("snake_case 字段名也认（后端若改用 json tag 不会破版）", () => {
    const view = parseRosterDiff({
      total: 1,
      changes: [{ change: "UPDATED", row: { student_id: "2202506854", name: "李四" } }],
    })
    expect(view.rows[0]?.studentId).toBe("2202506854")
    expect(view.rows[0]?.name).toBe("李四")
  })
})
