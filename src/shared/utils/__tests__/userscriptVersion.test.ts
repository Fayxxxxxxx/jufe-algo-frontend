import { readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

/**
 * 油猴脚本构建产物守护。
 *
 * `public/userscript/jufe-algo-sync.user.js` 是 `node packages/userscript/build.mjs --release`
 * 落盘的构建产物（源码在 `packages/userscript/`），不是手写文件。产物一旦落后于源码，
 * 已安装的脚本就会请求后端已删除的 v1 路由（`/api/user/plugin/*`、`/api/core/spider/*`），
 * 线上表现为 404。所以这里同时锁「产物版本 == 源码版本」与「产物只打 v2 端点」。
 */

const scriptDir = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(scriptDir, "../../../..")
const readPublic = (name: string): string =>
  // 注意：happy-dom 环境会替换全局 URL，new URL(相对路径, file:) 会解析到盘符根；
  // 这里用 node:path 显式从本文件目录上溯到仓库根的 public/userscript/。
  readFileSync(resolve(repoRoot, "public/userscript", name), "utf8")

const USER_JS = readPublic("jufe-algo-sync.user.js")
const META_JS = readPublic("jufe-algo-sync.meta.js")

/** 当前产物版本；bump packages/userscript/package.json 后重跑 --release 再同步这里。 */
const CURRENT_VERSION = "0.3.0"

/** 产物版本必须与 packages/userscript/package.json 同源（build.mjs 的 define 注入）。 */
const PACKAGE_VERSION: string = JSON.parse(
  readFileSync(resolve(repoRoot, "packages/userscript/package.json"), "utf8"),
).version

/** 取 UserScript 元数据块里的 @version */
const metadataVersion = (source: string): string => {
  const match = /^\/\/ @version\s+(\S+)/m.exec(source)
  if (!match) throw new Error("缺少 @version 元数据")
  return match[1]
}

describe("userscript 版本一致性", () => {
  it("meta.js / user.js / 产物内 USERSCRIPT_VERSION 与当前版本一致", () => {
    const metaVersion = metadataVersion(META_JS)
    expect(metaVersion).toMatch(/^\d+\.\d+\.\d+$/)
    expect(metaVersion).toBe(CURRENT_VERSION)
    expect(metadataVersion(USER_JS)).toBe(metaVersion)
    expect(USER_JS).toContain('var USERSCRIPT_VERSION = "' + metaVersion + '";')
  })

  it("产物版本与 packages/userscript/package.json 同源（防止再次落盘过期产物）", () => {
    expect(metadataVersion(USER_JS)).toBe(PACKAGE_VERSION)
  })

  it("meta.js 只包含元数据块（不含脚本正文）", () => {
    expect(META_JS.trimEnd().endsWith("// ==/UserScript==")).toBe(true)
    expect(META_JS.split("\n").length).toBeLessThan(30)
  })
})

describe("userscript v2 协议端点", () => {
  it("产物只打 /api/plugin/* 的 v2 端点", () => {
    for (const endpoint of [
      "/api/plugin/claims",
      "/api/plugin/tokens",
      "/api/plugin/sync-sessions",
    ]) {
      expect(USER_JS).toContain(endpoint)
      expect(endpoint.startsWith("/api/plugin/")).toBe(true)
    }
    // 状态与分页共用 /api/plugin/sync-sessions/{id}[/pages]
    expect(USER_JS).toContain(
      '"/api/plugin/sync-sessions/" + encodeURIComponent(sessionId) + "/pages"',
    )
  })

  it("不残留 v1 端点（v2 后端没有这些路由，线上会 404）", () => {
    for (const legacy of ["/api/user/plugin", "/api/core/spider"]) {
      expect(USER_JS).not.toContain(legacy)
      expect(META_JS).not.toContain(legacy)
    }
  })
})

describe("userscript 协议常量", () => {
  it("插件协议 Header 为 X-Plugin-*，协议版本 1", () => {
    expect(USER_JS).toContain('protocolVersion: "X-Plugin-Protocol-Version"')
    expect(USER_JS).toContain('deviceToken: "X-Plugin-Token"')
    expect(USER_JS).toContain('sessionToken: "X-Plugin-Session-Token"')
    expect(USER_JS).toContain("var PLUGIN_PROTOCOL_VERSION = 1;")
    expect(USER_JS).not.toContain("X-Jufe-Plugin-Token")
    expect(USER_JS).not.toContain("X-Jufe-Sync-Session")
  })

  it("API 基址与授权页路径指向线上站点", () => {
    expect(USER_JS).toContain('var DEFAULT_API_ORIGIN = "https://47.98.117.254";')
    expect(USER_JS).toContain('var AUTHORIZE_PAGE_PATH = "/plugin/authorize";')
    expect(USER_JS).not.toContain("/plugin/sync/authorize")
  })

  it("授权页 postMessage 消息类型与授权页一致", () => {
    expect(USER_JS).toContain('var AUTHORIZE_MESSAGE_PKCE = "jufe-algo:plugin-pkce";')
    expect(USER_JS).toContain('var AUTHORIZE_MESSAGE_CLAIM = "jufe-algo:plugin-claim";')
  })

  it("同步重启上限与 digest 口径与后端一致", () => {
    expect(USER_JS).toContain("var PLUGIN_MAX_SYNC_RESTARTS = 3;")
    expect(USER_JS).toContain('var PLUGIN_SYNC_RESTART_EXCEEDED_CODE = "SYNC_RESTART_EXCEEDED";')
    expect(USER_JS).toContain("async function computePageDigest(records)")
  })

  it("凭据只进 GM 存储；不写 localStorage / Cookie", () => {
    expect(USER_JS).toContain('"jufe-algo.')
    expect(USER_JS).toMatch(/GM_(?:get|set|delete)Value/)
    expect(USER_JS).not.toMatch(/localStorage\s*\.\s*(?:get|set|remove)Item/)
    expect(USER_JS).not.toContain("document.cookie")
    expect(USER_JS.toLowerCase()).not.toContain("goalgo")
  })
})

describe("userscript 产物形态与安装元数据", () => {
  it("单文件 IIFE，无 ESM 残留", () => {
    expect(USER_JS.startsWith("// ==UserScript==")).toBe(true)
    expect(/^\(\(\) => \{$/m.test(USER_JS)).toBe(true)
    expect(/^(?:import|export)\s/m.test(USER_JS)).toBe(false)
  })

  it("@match / @connect / 更新地址指向新站点", () => {
    for (const match of [
      "// @match        https://www.luogu.com.cn/*",
      "// @match        https://luogu.com.cn/*",
      "// @match        https://qoj.ac/*",
    ]) {
      expect(META_JS).toContain(match)
      expect(USER_JS).toContain(match)
    }
    expect(META_JS).toContain(
      "// @updateURL    https://47.98.117.254/userscript/jufe-algo-sync.meta.js",
    )
    expect(META_JS).toContain(
      "// @downloadURL  https://47.98.117.254/userscript/jufe-algo-sync.user.js",
    )
    expect(META_JS).toContain("// @connect      47.98.117.254")
    expect(META_JS).toContain("// @connect      qoj.ac")
    expect(META_JS).toContain("// @connect      www.luogu.com.cn")
  })
})
