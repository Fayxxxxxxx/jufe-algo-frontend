/**
 * 油猴脚本更新检查：解析 meta.js 的 @version，做 semver 比较。
 *
 * 只做纯函数（meta 解析 / 版本比较 / 拉取结果），网络与 window.open 由 index.ts 注入，
 * 便于单测覆盖「已最新 / 有更新 / 失败」三个分支。
 */
import type { PluginFetch } from "./protocol"

export type UpdateCheckResult =
  { kind: "latest"; version: string } | { kind: "available"; version: string; downloadUrl: string }

export interface CheckUserscriptUpdateInput {
  currentVersion: string
  metaUrl: string
  downloadUrl: string
  fetchImpl: PluginFetch
  now?: () => number
}

/** 从 meta.js 的 UserScript 头解析 @version（只接受 x.y.z）。 */
export const parseUserscriptMetaVersion = (meta: string): string | null => {
  const match = /@version\s+(\d+\.\d+\.\d+)\b/.exec(meta)
  return match?.[1] ?? null
}

/** semver 三段比较：左大于右返回正数，相等 0，小于负数。 */
export const compareVersions = (left: string, right: string): number => {
  const a = left.split(".").map(Number)
  const b = right.split(".").map(Number)
  for (let index = 0; index < 3; index += 1) {
    const diff = (a[index] ?? 0) - (b[index] ?? 0)
    if (diff !== 0) return diff
  }
  return 0
}

/**
 * 拉取 meta.js 并判断是否有新版本。
 *
 * - cache:no-store + 时间戳 query，避免 CDN/浏览器缓存；
 * - meta 无法解析或请求失败时抛错，由 UI 显示「检查更新失败」；
 * - 有更新时返回下载地址，index.ts 负责 window.open（Tampermonkey 接管安装）。
 */
export const checkUserscriptUpdate = async (
  input: CheckUserscriptUpdateInput,
): Promise<UpdateCheckResult> => {
  const separator = input.metaUrl.includes("?") ? "&" : "?"
  const metaUrl = input.metaUrl + separator + "t=" + (input.now?.() ?? Date.now())
  const response = await input.fetchImpl(metaUrl, {
    cache: "no-store",
    headers: { Accept: "text/plain" },
  })
  if (!response.ok) throw new Error("检查更新失败，请稍后重试")
  const latest = parseUserscriptMetaVersion(await response.text())
  if (!latest) throw new Error("检查更新失败，请稍后重试")
  return compareVersions(latest, input.currentVersion) > 0
    ? { kind: "available", version: latest, downloadUrl: input.downloadUrl }
    : { kind: "latest", version: input.currentVersion }
}
