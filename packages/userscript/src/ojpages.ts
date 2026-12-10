// =============================================================================
// packages/userscript/src/ojpages.ts — 洛谷 / QOJ 提交页面抓取（行为对照 public 旧脚本 oracle）
//
// 只做两件事：
//   1. 从当前登录页解析「当前 OJ 账号」（洛谷数字 UID / QOJ 用户名）；
//   2. 按页读取提交列表并归一成 PluginSyncRecord（protocol.ts）。
//
// 红线：
//   · 只请求白名单 origin（www.luogu.com.cn / luogu.com.cn / qoj.ac），URL 固定模板，不 fetch 用户输入；
//   · 不解析/上传代码内容，只取提交号、题号、题名、判题结果、语言、时间；
//   · 触发风控/人机验证时抛 CHALLENGE，由 UI 提示用户先手动验证，**绝不自动重试**（08 §2.9-6）。
// =============================================================================

import {
  PLUGIN_PER_PAGE_LIMITS,
  type PluginPlatform,
  type PluginSyncRecord,
  type PluginVerdict,
} from "./protocol"
import type { PluginPageSlice, PluginPageSource } from "./sync"

/** 抓取一页 HTML 的最小响应（便于单测/模拟注入）。 */
export interface OjPageResponse {
  url: string
  status: number
  text: string
}

export type OjPageFetcher = (url: string) => Promise<OjPageResponse>

export type OjPageErrorCode =
  | "LOGIN_REQUIRED"
  | "CHALLENGE"
  | "LAYOUT_CHANGED"
  | "ACCOUNT_MISMATCH"
  | "PAGE_UNAVAILABLE"
  | "PAGE_LIMIT"

/** OJ 页面异常：message 一律中文可直接展示。 */
export class OjPageError extends Error {
  readonly code: OjPageErrorCode

  constructor(code: OjPageErrorCode, message: string) {
    super(message)
    this.name = "OjPageError"
    this.code = code
  }
}

/** 允许抓取的 OJ origin（精确匹配，不做通配）。 */
export const OJ_ORIGINS: Readonly<Record<PluginPlatform, readonly string[]>> = {
  LUOGU: ["https://www.luogu.com.cn", "https://luogu.com.cn"],
  QOJ: ["https://qoj.ac"],
}

/** 单平台页数上限（08 §2.9-4：洛谷 500、QOJ 200）。 */
export const OJ_MAX_PAGES: Readonly<Record<PluginPlatform, number>> = {
  LUOGU: 500,
  QOJ: 200,
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined
}

function positiveInteger(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : undefined
}

function nonNegativeInteger(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined
}

function numericUid(value: unknown): string | undefined {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) return String(value)
  if (typeof value === "string" && /^[1-9][0-9]*$/.test(value)) return value
  return undefined
}

/** 洛谷提交状态 → 统一判题结果（口径沿用旧 v1 后端 normalizeLuoGuStatus）。 */
export function luoguStatusToVerdict(status: number): PluginVerdict {
  switch (status) {
    case 12:
      return "AC"
    case 2:
      return "COMPILE_ERROR"
    case 3:
      return "OUTPUT_LIMIT_EXCEEDED"
    case 4:
      return "MEMORY_LIMIT_EXCEEDED"
    case 5:
      return "TIME_LIMIT_EXCEEDED"
    case 6:
    case 11:
    case 14:
      return "WRONG_ANSWER"
    case 7:
      return "RUNTIME_ERROR"
    default:
      return "UNKNOWN"
  }
}

/** QOJ 文本判题结果 → 统一判题结果（未知文本归 UNKNOWN，不猜）。 */
export function qojVerdictFromText(value: string): PluginVerdict {
  const text = value.trim().toLowerCase()
  if (!text) return "UNKNOWN"
  if (text === "accepted" || text === "ac") return "AC"
  if (text.startsWith("wrong answer") || text.startsWith("wrong")) return "WRONG_ANSWER"
  if (text.startsWith("time limit")) return "TIME_LIMIT_EXCEEDED"
  if (text.startsWith("memory limit")) return "MEMORY_LIMIT_EXCEEDED"
  if (text.startsWith("runtime error")) return "RUNTIME_ERROR"
  if (text.startsWith("compil")) return "COMPILE_ERROR"
  if (text.startsWith("output limit")) return "OUTPUT_LIMIT_EXCEEDED"
  if (text.startsWith("presentation")) return "PRESENTATION_ERROR"
  if (text.startsWith("unaccepted") || text.startsWith("fail")) return "WRONG_ANSWER"
  return "UNKNOWN"
}

/** 洛谷 status → 展示用语言（沿用旧脚本口径：34=C++，其余 Others）。 */
function luoguLanguage(language: number): string {
  return language === 34 ? "C++" : "Others"
}

/**
 * 解析洛谷页面内嵌上下文（lentille / _feInjection），返回 JSON 对象。
 * 结构变化时抛 LAYOUT_CHANGED（不猜 HTML）。
 */
export function extractLuoguContext(html: string): Record<string, unknown> {
  if (/<title[^>]*>[^<]*(?:登录|login)[^<]*<\/title>/i.test(html)) {
    throw new OjPageError("LOGIN_REQUIRED", "请先在洛谷登录后再同步。")
  }
  const injected =
    /window\._feInjection\s*=\s*JSON\.parse\(decodeURIComponent\("((?:\\.|[^"\\])*)"\)\)/s.exec(
      html,
    )?.[1]
  if (injected) {
    try {
      const context = asRecord(JSON.parse(decodeURIComponent(injected)))
      if (context) return context
    } catch {
      /* 落到下面的统一错误 */
    }
    throw new OjPageError("LAYOUT_CHANGED", "洛谷页面结构发生变化，插件无法解析；请升级插件版本。")
  }
  const lentille = /<script\b[^>]*\bid=["']lentille-context["'][^>]*>([\s\S]*?)<\/script\s*>/i.exec(
    html,
  )?.[1]
  if (lentille) {
    try {
      const parsed = asRecord(JSON.parse(lentille.trim()))
      if (parsed) {
        const nested = asRecord(parsed.data)
        return nested ? { ...parsed, data: nested } : parsed
      }
    } catch {
      /* 落到下面的统一错误 */
    }
  }
  throw new OjPageError("LAYOUT_CHANGED", "洛谷页面结构发生变化，插件无法解析；请升级插件版本。")
}

/** 从洛谷上下文读当前登录 UID（未登录抛 LOGIN_REQUIRED）。 */
export function parseLuoguCurrentUid(html: string): string {
  const context = extractLuoguContext(html)
  const data = asRecord(context.data)
  const direct =
    asRecord(context.currentUser) ??
    asRecord(context.user) ??
    asRecord(data?.currentUser) ??
    asRecord(data?.user)
  const uid = numericUid(direct?.uid)
  if (!uid) throw new OjPageError("LOGIN_REQUIRED", "请先在洛谷登录后再同步。")
  return uid
}

/**
 * 从 Cookie 读洛谷 UID（`_uid=` 必须是正整数）；没有/非法返回 undefined。
 * 当前页 HTML 解析失败时兜底（与 GoAlgo 0.2.11 的 readLuoguUidCookie 同口径）。
 */
export function readLuoguUidCookie(cookie: string): string | undefined {
  const value = cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("_uid="))
    ?.slice(5)
  return value && /^[1-9][0-9]*$/.test(value) ? value : undefined
}

/** 当前页 HTML 能解析出 UID 就用；解析失败（未登录/结构变化）交给 cookie/首页兜底。 */
function currentPageLuoguUid(html: string | undefined): string | undefined {
  if (!html) return undefined
  try {
    return parseLuoguCurrentUid(html)
  } catch {
    return undefined
  }
}

/** 记录页解析结果（remoteCount/perPage 用于 start 与进度）。 */
export interface OjRecordPage {
  remoteCount: number
  perPage: number
  records: PluginSyncRecord[]
  hasNext: boolean
  checkpoint?: string
}

/** 洛谷上下文显式「需要登录」标记（GoAlgo isLoginContext 同款）。 */
function isLuoguLoginContext(context: Record<string, unknown>): boolean {
  const data = asRecord(context.data)
  const error = asRecord(data?.error)
  const errorData = asRecord(data?.errorData) ?? asRecord(error?.errorData)
  return (
    data?.needLogin === 1 ||
    error?.needLogin === 1 ||
    errorData?.needLogin === 1 ||
    error?.errorType === "LuoguWeb\\Spilopelia\\Exception\\UserUnloginException"
  )
}

/** 解析洛谷 /record/list 页面（失败一律 LAYOUT_CHANGED，不做静默丢弃）。 */
export function parseLuoguRecordPage(
  html: string,
  options: { expectedUid: string; page: number },
): OjRecordPage {
  const context = extractLuoguContext(html)
  if (isLuoguLoginContext(context)) {
    throw new OjPageError("LOGIN_REQUIRED", "请先在洛谷登录后再同步。")
  }
  const data = asRecord(context.data)
  const currentData = asRecord(context.currentData)
  const container = asRecord(currentData?.records) ?? asRecord(data?.records)
  const rawRecords = container?.result
  const perPage = positiveInteger(container?.perPage)
  const remoteCount = nonNegativeInteger(container?.count)
  if (!Array.isArray(rawRecords) || perPage === undefined || remoteCount === undefined) {
    throw new OjPageError(
      "LAYOUT_CHANGED",
      "洛谷记录页结构发生变化，插件无法解析；请升级插件版本。",
    )
  }
  if (perPage > 20 || rawRecords.length > perPage) {
    throw new OjPageError("LAYOUT_CHANGED", "洛谷记录页每页条数异常，插件已停止解析。")
  }
  if (rawRecords.length === 0 && remoteCount > (options.page - 1) * perPage) {
    throw new OjPageError("PAGE_UNAVAILABLE", "洛谷记录页返回空页但仍有记录，请稍后重试。")
  }
  const records: PluginSyncRecord[] = []
  const seen = new Set<string>()
  for (const raw of rawRecords) {
    const record = asRecord(raw)
    const problem = asRecord(record?.problem)
    const user = asRecord(record?.user)
    if (!record || !problem || !user) {
      throw new OjPageError(
        "LAYOUT_CHANGED",
        "洛谷记录页结构发生变化，插件无法解析；请升级插件版本。",
      )
    }
    const rowUid = numericUid(user.uid)
    if (rowUid !== options.expectedUid) {
      throw new OjPageError(
        "ACCOUNT_MISMATCH",
        "洛谷记录页里的提交不属于当前登录账号，已停止同步。",
      )
    }
    const submitId = positiveInteger(record.id)
    const submitTime = positiveInteger(record.submitTime)
    const language = nonNegativeInteger(record.language)
    const status =
      typeof record.status === "number" && Number.isSafeInteger(record.status)
        ? record.status
        : undefined
    const title = typeof problem.title === "string" ? problem.title : problem.name
    const pid = typeof problem.pid === "string" ? problem.pid : ""
    if (
      submitId === undefined ||
      submitTime === undefined ||
      language === undefined ||
      status === undefined ||
      !/^[A-Za-z0-9_-]{1,64}$/.test(pid) ||
      typeof title !== "string"
    ) {
      throw new OjPageError(
        "LAYOUT_CHANGED",
        "洛谷记录页结构发生变化，插件无法解析；请升级插件版本。",
      )
    }
    const externalId = String(submitId)
    if (seen.has(externalId)) {
      throw new OjPageError("LAYOUT_CHANGED", "洛谷记录页出现重复提交号，插件已停止解析。")
    }
    seen.add(externalId)
    records.push({
      external_submit_id: externalId,
      problem_key: pid,
      problem_name: title.slice(0, 200),
      verdict: luoguStatusToVerdict(status),
      language: luoguLanguage(language),
      submitted_at: new Date(submitTime * 1000).toISOString(),
    })
  }
  return {
    remoteCount,
    perPage,
    records,
    hasNext: options.page * perPage < remoteCount,
  }
}

/** QOJ 人机验证 / Cloudflare 挑战页判定（命中后不自动重试）。 */
export function isQojChallenge(html: string): boolean {
  return /Just a moment|cf-chl-|challenge-platform|cf-browser-verification|Attention Required/i.test(
    html,
  )
}

/** 从 QOJ 页面读当前登录用户名（未登录抛 LOGIN_REQUIRED）。 */
export function parseQojCurrentUsername(html: string): string {
  if (isQojChallenge(html)) {
    throw new OjPageError(
      "CHALLENGE",
      "QOJ 触发了人机验证：请先在浏览器里手动完成验证，再点重试（不会自动重试）。",
    )
  }
  const logoutAt = html.search(/href=["'][^"']*\/logout(?:\?|["'])/i)
  if (logoutAt < 0) throw new OjPageError("LOGIN_REQUIRED", "请先在 QOJ 登录后再同步。")
  const profiles = [
    ...html
      .slice(0, logoutAt)
      .matchAll(/href=["'][^"']*\/user\/profile\/([A-Za-z0-9_]{1,64})["']/gi),
  ]
  const username = profiles.at(-1)?.[1]
  if (!username) throw new OjPageError("LOGIN_REQUIRED", "请先在 QOJ 登录后再同步。")
  return username
}

function htmlText(value: string): string {
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim()
}

/** QOJ 展示时间按 Asia/Shanghai（UTC+8）解析为 ISO；格式不符返回 undefined。 */
export function qojTimeToIso(value: string): string | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(value.trim())
  if (!match) return undefined
  const [, year, month, day, hour, minute, second] = match
  const milliseconds = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour) - 8,
    Number(minute),
    Number(second),
  )
  return Number.isFinite(milliseconds) ? new Date(milliseconds).toISOString() : undefined
}

/** 解析 QOJ /submissions 页面（HTML 表格；行顺序即页面顺序）。 */
export function parseQojRecordPage(
  html: string,
  options: { expectedUsername: string; page: number; requestedUrl?: string; finalUrl?: string },
): OjRecordPage {
  if (isQojChallenge(html)) {
    throw new OjPageError(
      "CHALLENGE",
      "QOJ 触发了人机验证：请先在浏览器里手动完成验证，再点重试（不会自动重试）。",
    )
  }
  if (/\/login(?:\?|["'])/i.test(html) && !/\/logout(?:\?|["'])/i.test(html)) {
    throw new OjPageError("LOGIN_REQUIRED", "请先在 QOJ 登录后再同步。")
  }
  const tbody = /<tbody\b[^>]*>([\s\S]*?)<\/tbody>/i.exec(html)?.[1]
  if (!tbody) {
    throw new OjPageError(
      "LAYOUT_CHANGED",
      "QOJ 提交页结构发生变化，插件无法解析；请升级插件版本。",
    )
  }
  const rows = [...tbody.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)]
  const records: PluginSyncRecord[] = []
  const seen = new Set<string>()
  for (const row of rows) {
    const rowHtml = row[1] ?? ""
    const cells = [...rowHtml.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)]
    if (cells.length < 9) {
      throw new OjPageError(
        "LAYOUT_CHANGED",
        "QOJ 提交页结构发生变化，插件无法解析；请升级插件版本。",
      )
    }
    const submitterIndex = cells.findIndex((cell) => /\/user\/profile\//i.test(cell[2] ?? ""))
    if (submitterIndex < 0) {
      throw new OjPageError(
        "LAYOUT_CHANGED",
        "QOJ 提交页结构发生变化，插件无法解析；请升级插件版本。",
      )
    }
    const submitter = /\/user\/profile\/([A-Za-z0-9_]{1,64})/i.exec(
      cells[submitterIndex]?.[2] ?? "",
    )?.[1]
    if (!submitter) {
      throw new OjPageError(
        "LAYOUT_CHANGED",
        "QOJ 提交页结构发生变化，插件无法解析；请升级插件版本。",
      )
    }
    if (submitter !== options.expectedUsername) {
      throw new OjPageError(
        "ACCOUNT_MISMATCH",
        "当前 QOJ 账号与同步账号不一致，已停止同步（不会写入数据）。",
      )
    }
    const submitId =
      /\/submission\/(\d+)/i.exec(rowHtml)?.[1] ?? htmlText(cells[0]?.[2] ?? "").replace(/^#/, "")
    if (!/^[1-9][0-9]*$/.test(submitId)) {
      throw new OjPageError("LAYOUT_CHANGED", "QOJ 提交页缺少提交号，插件已停止解析。")
    }
    const problemCell = cells[submitterIndex - 1]?.[2] ?? rowHtml
    const pid = /href=["'][^"']*\/problem\/(\d+)["']/i.exec(problemCell)?.[1]
    if (!pid) {
      throw new OjPageError("LAYOUT_CHANGED", "QOJ 提交页缺少题号，插件已停止解析。")
    }
    const labelText = htmlText(
      /href=["'][^"']*\/problem\/\d+["'][^>]*>([\s\S]*?)<\/a>/i.exec(problemCell)?.[1] ?? "",
    )
    const verdictText = htmlText(cells[submitterIndex + 1]?.[2] ?? "")
    const languageName = htmlText(cells[submitterIndex + 4]?.[2] ?? "")
    const timeText = htmlText(cells[submitterIndex + 6]?.[2] ?? "")
    const submittedAt = qojTimeToIso(timeText)
    if (!verdictText || !languageName || !submittedAt) {
      throw new OjPageError("LAYOUT_CHANGED", "QOJ 提交页字段不完整，插件已停止解析。")
    }
    if (seen.has(submitId)) {
      throw new OjPageError("LAYOUT_CHANGED", "QOJ 提交页出现重复提交号，插件已停止解析。")
    }
    seen.add(submitId)
    records.push({
      external_submit_id: submitId,
      problem_key: pid,
      problem_name: (labelText && labelText !== pid ? labelText : "#" + pid).slice(0, 200),
      verdict: qojVerdictFromText(verdictText),
      language: languageName,
      submitted_at: submittedAt,
    })
  }
  const hasNext = new RegExp("(?:[?&]|&amp;)page=" + (options.page + 1) + "(?:[^0-9]|$)", "i").test(
    html,
  )
  return { remoteCount: records.length, perPage: Math.max(1, records.length), records, hasNext }
}

/** 校验 origin 属于该平台白名单（防止拼出任意 URL）。 */
export function assertOjOrigin(platform: PluginPlatform, origin: string): string {
  let parsed: URL
  try {
    parsed = new URL(origin)
  } catch {
    throw new OjPageError("PAGE_UNAVAILABLE", "OJ 站点地址不合法，已停止同步。")
  }
  if (!OJ_ORIGINS[platform].includes(parsed.origin)) {
    throw new OjPageError("PAGE_UNAVAILABLE", "OJ 站点不在允许抓取的范围内，已停止同步。")
  }
  return parsed.origin
}

/** 构建记录页 URL（固定模板；参数只来自已校验的账号与页码）。 */
export function buildOjRecordUrl(
  platform: PluginPlatform,
  origin: string,
  account: string,
  page: number,
): string {
  const base = assertOjOrigin(platform, origin)
  if (platform === "LUOGU") {
    return base + "/record/list?user=" + encodeURIComponent(account) + "&page=" + String(page)
  }
  return base + "/submissions?page=" + String(page) + "&submitter=" + encodeURIComponent(account)
}

export interface OjPageSourceOptions {
  platform: PluginPlatform
  /** 已登录的 OJ 账号（洛谷数字 UID / QOJ 用户名）。 */
  account: string
  origin: string
  fetchPage: OjPageFetcher
  /** 每页条数（默认按平台上限：洛谷 20、QOJ 100）。 */
  perPage?: number
}

/**
 * 创建 OJ 页面数据源（同步用）。
 *
 * remoteCount() 会逐页扫到最后一页并缓存，既拿到准确 remote_count，又避免重复抓取；
 * 页数超过平台上限时抛 PAGE_LIMIT（不假装成功）。
 */
export function createOjPageSource(options: OjPageSourceOptions): PluginPageSource {
  const platform = options.platform
  const perPage = options.perPage ?? PLUGIN_PER_PAGE_LIMITS[platform]
  const maxPages = OJ_MAX_PAGES[platform]
  const cache = new Map<number, OjRecordPage>()
  let totalRecords: number | null = null

  const load = async (page: number): Promise<OjRecordPage> => {
    const cached = cache.get(page)
    if (cached) return cached
    const requestedUrl = buildOjRecordUrl(platform, options.origin, options.account, page)
    const response = await options.fetchPage(requestedUrl)
    if (response.status === 401 || response.status === 403) {
      throw new OjPageError("LOGIN_REQUIRED", "OJ 登录态已失效，请重新登录后再同步。")
    }
    if (response.status === 404) {
      throw new OjPageError("PAGE_UNAVAILABLE", "OJ 记录页暂时不可用，请稍后重试。")
    }
    if (response.status < 200 || response.status >= 300) {
      throw new OjPageError(
        "PAGE_UNAVAILABLE",
        "OJ 记录页返回 HTTP " + response.status + "，请稍后重试。",
      )
    }
    const parsed =
      platform === "LUOGU"
        ? parseLuoguRecordPage(response.text, { expectedUid: options.account, page })
        : parseQojRecordPage(response.text, {
            expectedUsername: options.account,
            page,
            requestedUrl,
            finalUrl: response.url || requestedUrl,
          })
    cache.set(page, parsed)
    return parsed
  }

  return {
    platform,
    perPage,
    async remoteCount() {
      if (totalRecords !== null) return totalRecords
      let page = 1
      let total = 0
      while (page <= maxPages) {
        const slice = await load(page)
        total += slice.records.length
        if (!slice.hasNext) {
          totalRecords = total
          return total
        }
        page += 1
      }
      throw new OjPageError(
        "PAGE_LIMIT",
        "提交记录超过单次同步上限（" + maxPages + " 页），本次已停止；请稍后再试或联系管理员。",
      )
    },
    async fetchPage(page: number): Promise<PluginPageSlice> {
      const slice = await load(page)
      return { records: slice.records, hasNext: slice.hasNext }
    },
  }
}

/**
 * 发现当前登录的 OJ 账号（洛谷 UID / QOJ 用户名）。
 *
 * 只请求平台首页/提交页（不传用户输入）；风控挑战/未登录都抛明确错误。
 */
export async function discoverOjAccount(input: {
  platform: PluginPlatform
  origin: string
  fetchPage: OjPageFetcher
  /** 当前页面 HTML（洛谷优先从这里解析登录 UID，避免 fetch 首页拿不到登录态）。 */
  currentPageHtml?: string
  /** 当前页面 Cookie（洛谷 `_uid` 兜底）。 */
  cookie?: string
}): Promise<string> {
  const base = assertOjOrigin(input.platform, input.origin)
  if (input.platform === "LUOGU") {
    // 顺序与 GoAlgo 0.2.11 一致：当前页 HTML → _uid Cookie → 才 fetch 首页。
    const fromPage = currentPageLuoguUid(input.currentPageHtml)
    if (fromPage) return fromPage
    const fromCookie = readLuoguUidCookie(input.cookie ?? "")
    if (fromCookie) return fromCookie
    const response = await input.fetchPage(base + "/")
    if (response.status < 200 || response.status >= 300) {
      throw new OjPageError("PAGE_UNAVAILABLE", "OJ 页面暂时无法访问，请稍后重试。")
    }
    return parseLuoguCurrentUid(response.text)
  }
  const response = await input.fetchPage(base + "/submissions")
  if (response.status < 200 || response.status >= 300) {
    throw new OjPageError("PAGE_UNAVAILABLE", "OJ 页面暂时无法访问，请稍后重试。")
  }
  return parseQojCurrentUsername(response.text)
}
