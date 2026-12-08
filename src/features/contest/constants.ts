/** 比赛/赛历展示口径（唯一真相源） */
import type { ContestPhase } from "./api"

export const CONTEST_PHASE_TEXT: Record<string, string> = {
  UPCOMING: "未开始",
  RUNNING: "进行中",
  FINISHED: "已结束",
}

export const contestPhaseText = (phase?: string | null): string => {
  const key = typeof phase === "string" ? phase : ""
  return CONTEST_PHASE_TEXT[key] ?? (key || "—")
}

export const contestPhaseTone = (phase?: string | null): "ok" | "wait" | "none" => {
  switch (phase) {
    case "RUNNING":
      return "ok"
    case "UPCOMING":
      return "wait"
    default:
      return "none"
  }
}

export const CONTEST_PHASES: ContestPhase[] = ["UPCOMING", "RUNNING", "FINISHED"]

export const contestDurationText = (startAt?: string | null, endAt?: string | null): string => {
  if (!startAt || !endAt) return "—"
  const start = new Date(startAt).getTime()
  const end = new Date(endAt).getTime()
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return "—"
  const minutes = Math.round((end - start) / 60000)
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return hours > 0 ? hours + " 小时 " + rest + " 分" : rest + " 分"
}

/** 官方名次说明：不可得时 UI 必须显示「—」，不能写 0 */
export const OFFICIAL_RANK_UNAVAILABLE_NOTE = "该平台不提供官方名次（只显示站内排名）"
