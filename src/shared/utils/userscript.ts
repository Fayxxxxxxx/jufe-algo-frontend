/**
 * 油猴脚本安装页（P09）的展示常量 —— 唯一真相源。
 *
 * 版本事实来源：
 * - 源码包版本 = packages/userscript/package.json 的 version（当前 0.3.0）；
 * - 公开安装产物 = public/userscript/jufe-algo-sync.user.js（当前 0.1.5，旧协议 oracle；
 *   新协议要求脚本 ≥ 0.2.0，见 packages/userscript/README.md「版本与最低支持」）；
 * - 插件协议版本 = packages/userscript/src/protocol.ts 的 PLUGIN_PROTOCOL_VERSION（当前 1）。
 *
 * 本文件**不写站点 IP / 域名**：下载链接用站内相对路径，API 基址由脚本构建时注入并可被
 * GM 键覆盖（08 §2.9-6 部署可迁移），页面不重复一份地址。
 */

/** 仓库内源码包版本（packages/userscript/package.json） */
export const USERSCRIPT_SOURCE_VERSION = "0.3.0"

/** 新协议最低支持的脚本版本（0.1.5 只对接旧端点，无法在新协议下授权） */
export const USERSCRIPT_MIN_SUPPORTED_VERSION = "0.2.0"

/** 当前 public/ 下公开安装产物的版本（旧协议 oracle，待 --release 覆盖） */
export const USERSCRIPT_PUBLIC_VERSION = "0.1.5"

/** 插件协议版本（X-Plugin-Protocol-Version） */
export const USERSCRIPT_PROTOCOL_VERSION = 1

/** 站内安装/更新地址（相对路径，避免写死域名/IP） */
export const USERSCRIPT_DOWNLOAD_PATH = "/userscript/jufe-algo-sync.user.js"
export const USERSCRIPT_META_PATH = "/userscript/jufe-algo-sync.meta.js"

/** 支持平台（脚本 @match 白名单） */
export const USERSCRIPT_PLATFORMS = [
  { key: "LUOGU", label: "洛谷", hosts: "www.luogu.com.cn / luogu.com.cn" },
  { key: "QOJ", label: "QOJ", hosts: "qoj.ac" },
] as const
