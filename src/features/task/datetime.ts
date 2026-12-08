/**
 * 任务域时间工具：契约时间一律 RFC3339 UTC（_at 结尾），
 * 页面输入/展示一律 Asia/Shanghai（与全站 date.ts 口径一致，不依赖浏览器时区）。
 *
 * - toDateTimeLocal：RFC3339 → <input type="datetime-local"> 的 YYYY-MM-DDTHH:mm
 * - fromDateTimeLocal：上海本地输入 → RFC3339 UTC（Z），供 POST/PATCH
 * - formatTaskDateTime：RFC3339 → YYYY-MM-DD HH:mm（列表「数据同步至」与详情时间窗）
 */
import { DAY_MS, SHANGHAI_OFFSET_MS, shanghaiDateParts } from "@/shared/utils/date"

const padTwo = (value: number): string => (value < 10 ? "0" + value : String(value))

const parseDate = (value: unknown): Date | null => {
  if (typeof value !== "string" || !value.trim()) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

/** RFC3339 → YYYY-MM-DD HH:mm（Asia/Shanghai）；非法/空值回退 */
export const formatTaskDateTime = (value: unknown, fallback = "—"): string => {
  const date = parseDate(value)
  if (!date) return fallback
  const parts = shanghaiDateParts(date)
  return (
    parts.year +
    "-" +
    padTwo(parts.month) +
    "-" +
    padTwo(parts.day) +
    " " +
    padTwo(parts.hour) +
    ":" +
    padTwo(parts.minute)
  )
}

/** RFC3339 → YYYY-MM-DD（Asia/Shanghai） */
export const formatTaskDate = (value: unknown, fallback = "—"): string =>
  formatTaskDateTime(value, fallback).slice(0, 10)

/** RFC3339 → datetime-local 值（Asia/Shanghai）；非法回退空串 */
export const toDateTimeLocal = (value: unknown): string => {
  const date = parseDate(value)
  if (!date) return ""
  const parts = shanghaiDateParts(date)
  return (
    parts.year +
    "-" +
    padTwo(parts.month) +
    "-" +
    padTwo(parts.day) +
    "T" +
    padTwo(parts.hour) +
    ":" +
    padTwo(parts.minute)
  )
}

/** datetime-local（上海本地）→ RFC3339 UTC；非法返回 null */
export const fromDateTimeLocal = (value: string): string | null => {
  const matched = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(String(value || "").trim())
  if (!matched) return null
  const year = Number(matched[1])
  const month = Number(matched[2])
  const day = Number(matched[3])
  const hour = Number(matched[4])
  const minute = Number(matched[5])
  if (
    !Number.isFinite(year) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null
  }
  const utcMs = Date.UTC(year, month - 1, day, hour, minute) - SHANGHAI_OFFSET_MS
  return new Date(utcMs).toISOString()
}

/** 当前时间 → datetime-local（上海） */
export const nowDateTimeLocal = (now: Date = new Date()): string =>
  toDateTimeLocal(now.toISOString())

/** 当前时间 + N 天 → datetime-local（上海），用于默认截止时间 */
export const plusDaysDateTimeLocal = (days: number, now: Date = new Date()): string =>
  toDateTimeLocal(new Date(now.getTime() + Math.max(0, days) * DAY_MS).toISOString())

/** 时间窗跨度（毫秒）；任一端非法返回 null */
export const windowSpanMs = (startLocal: string, dueLocal: string): number | null => {
  const start = fromDateTimeLocal(startLocal)
  const due = fromDateTimeLocal(dueLocal)
  if (!start || !due) return null
  return new Date(due).getTime() - new Date(start).getTime()
}
