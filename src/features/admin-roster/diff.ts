/**
 * 名单 diff 快照的安全投影（W2-18）。
 *
 * 契约里 RosterImport.diff 是开放对象（jsonb：DiffSummary{total,added,updated,unchanged,changes}），
 * 生成类型给的是 { [key: string]: unknown } —— 这不是「手写 DTO」，是把未知快照投影成
 * 界面需要的行模型；所有字段都做防御式读取，缺字段/换字段名都不会崩。
 *
 * 注意：后端 RosterRow 没有 json tag，所以 row 里的字段是 Go 原名
 * （RowNo/StudentID/Name/College/Major/ClassName），这里两种写法都兼容。
 */

export type RosterChangeKind = "ADDED" | "UPDATED" | "UNCHANGED" | string

export interface RosterDiffRow {
  change: RosterChangeKind
  rowNo: number
  studentId: string
  name: string
  college: string
  major: string
  className: string
}

export interface RosterDiffView {
  total: number
  added: number
  updated: number
  unchanged: number
  rows: RosterDiffRow[]
}

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null

const text = (record: Record<string, unknown> | null, ...keys: string[]): string => {
  if (!record) return ""
  for (const key of keys) {
    const value = record[key]
    if (typeof value === "string" && value) return value
    if (typeof value === "number") return String(value)
  }
  return ""
}

const num = (record: Record<string, unknown> | null, key: string): number => {
  const value = Number(record?.[key])
  return Number.isFinite(value) ? value : 0
}

/** 把 diff 快照投影成界面行；快照为 null/非法时返回全 0 的空视图 */
export const parseRosterDiff = (raw: unknown): RosterDiffView => {
  const root = asRecord(raw)
  const changes = Array.isArray(root?.changes) ? (root?.changes as unknown[]) : []
  const rows: RosterDiffRow[] = changes.map((item) => {
    const change = asRecord(item)
    const row = asRecord(change?.row)
    return {
      change: text(change, "change") || "UNKNOWN",
      rowNo: num(row, "RowNo") || num(row, "row_no") || num(row, "rowNo"),
      studentId: text(row, "StudentID", "student_id", "studentId"),
      name: text(row, "Name", "name"),
      college: text(row, "College", "college"),
      major: text(row, "Major", "major"),
      className: text(row, "ClassName", "class_name", "className"),
    }
  })
  return {
    total: num(root, "total") || rows.length,
    added: num(root, "added"),
    updated: num(root, "updated"),
    unchanged: num(root, "unchanged"),
    rows,
  }
}
