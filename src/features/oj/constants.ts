/**
 * OJ 绑定 / 插件授权的展示口径（唯一真相源，页面禁止再写一份）。
 *
 * 关键业务事实（08 §2.6 / §2.9）：
 * - 洛谷 / QOJ **只能插件同步**（服务端不抓）；CF / AtCoder / 牛客 / 力扣 服务端可抓。
 * - 力扣仅支持中国站 leetcode.cn（国际站明确拒绝），且**只有生涯汇总，没有时间窗明细**。
 * - 教师角色不能绑定 OJ（接口 403），入口也不显示。
 */
import type { Platform, SyncStatus } from "./api"

export interface PlatformMeta {
  platform: Platform
  label: string
  /** 需要浏览器插件同步（服务端抓不到） */
  needsPlugin: boolean
  /** service 端可抓（洛谷/QOJ 为 false） */
  serverSync: boolean
  /** 绑定输入框提示 / 平台限制说明 */
  note: string
  /** 输入框 placeholder */
  usernamePlaceholder: string
}

export const PLATFORM_META: PlatformMeta[] = [
  {
    platform: "CODEFORCES",
    label: "CodeForces",
    needsPlugin: false,
    serverSync: true,
    note: "填 CF handle（区分大小写）。服务端定时抓取公开提交。",
    usernamePlaceholder: "如 tourist",
  },
  {
    platform: "ATCODER",
    label: "AtCoder",
    needsPlugin: false,
    serverSync: true,
    note: "填 AtCoder 用户名。服务端定时抓取公开提交。",
    usernamePlaceholder: "如 chokudai",
  },
  {
    platform: "NOWCODER",
    label: "牛客",
    needsPlugin: false,
    serverSync: true,
    note: "填牛客用户名（不是昵称）。服务端定时抓取。",
    usernamePlaceholder: "牛客用户名",
  },
  {
    platform: "LEETCODE",
    label: "力扣",
    needsPlugin: false,
    serverSync: true,
    note: "仅支持中国站 leetcode.cn（国际站 leetcode.com 不支持）。只有生涯汇总，时间窗与每日明细不含力扣。",
    usernamePlaceholder: "leetcode.cn 用户名",
  },
  {
    platform: "LUOGU",
    label: "洛谷",
    needsPlugin: true,
    serverSync: false,
    note: "需安装浏览器插件并在洛谷页面内完成同步（服务端不抓取）。",
    usernamePlaceholder: "洛谷用户名或 UID",
  },
  {
    platform: "QOJ",
    label: "QOJ",
    needsPlugin: true,
    serverSync: false,
    note: "需安装浏览器插件并在 QOJ 页面内完成同步；首次同步会校验当前登录账号与授权账号一致。",
    usernamePlaceholder: "QOJ 用户名",
  },
]

export const platformMetaOf = (platform?: string | null): PlatformMeta | null => {
  const key = typeof platform === "string" ? platform.trim().toUpperCase() : ""
  return PLATFORM_META.find((item) => item.platform === key) ?? null
}

/** 同步状态 → 中文 */
export const SYNC_STATUS_TEXT: Record<string, string> = {
  IDLE: "空闲",
  QUEUED: "排队中",
  RUNNING: "同步中",
  SUCCEEDED: "同步成功",
  FAILED: "同步失败",
}

export const syncStatusText = (status?: string | null): string => {
  const key = typeof status === "string" ? status : ""
  return SYNC_STATUS_TEXT[key] ?? (key || "未知")
}

/** 同步状态 → 五态色类（.st 的 ok/wait/none/bad） */
export const syncStatusTone = (status?: string | null): "ok" | "wait" | "none" | "bad" => {
  switch (status) {
    case "SUCCEEDED":
      return "ok"
    case "QUEUED":
    case "RUNNING":
      return "wait"
    case "FAILED":
      return "bad"
    default:
      return "none"
  }
}

/** 是否需要继续轮询（QUEUED / RUNNING 才算进行中） */
export const isSyncing = (status?: SyncStatus | string | null): boolean =>
  status === "QUEUED" || status === "RUNNING"

export const SYNC_MODE_TEXT: Record<string, string> = {
  SERVER: "服务端抓取",
  PLUGIN: "插件同步",
}

export const syncModeText = (mode?: string | null): string => {
  const key = typeof mode === "string" ? mode : ""
  return SYNC_MODE_TEXT[key] ?? (key || "未知")
}

/** 插件授权状态 → 中文 */
export const AUTH_STATUS_TEXT: Record<string, string> = {
  PENDING: "待领取",
  ACTIVE: "已生效",
  REVOKED: "已撤销",
}

export const authStatusText = (status?: string | null): string => {
  const key = typeof status === "string" ? status : ""
  return AUTH_STATUS_TEXT[key] ?? (key || "未知")
}

export const authStatusTone = (status?: string | null): "ok" | "wait" | "none" | "bad" => {
  switch (status) {
    case "ACTIVE":
      return "ok"
    case "PENDING":
      return "wait"
    case "REVOKED":
      return "bad"
    default:
      return "none"
  }
}

/** 插件平台展示名（只有洛谷 / QOJ） */
export const PLUGIN_PLATFORMS = ["LUOGU", "QOJ"] as const

export const pluginPlatformLabel = (platform?: string | null): string => {
  const key = typeof platform === "string" ? platform.toUpperCase() : ""
  return key === "LUOGU" ? "洛谷" : key === "QOJ" ? "QOJ" : key || "未知平台"
}

/** 绑定用户名前端早校验（真实唯一性/归属由后端判定） */
export const checkOjUsername = (username: unknown): { ok: boolean; error: string } => {
  const value = typeof username === "string" ? username.trim() : String(username ?? "").trim()
  if (!value) return { ok: false, error: "请填写 OJ 用户名" }
  if (value.length > 64) return { ok: false, error: "用户名过长（最多 64 字符）" }
  if (/\s/.test(value)) return { ok: false, error: "用户名不能包含空格" }
  return { ok: true, error: "" }
}
