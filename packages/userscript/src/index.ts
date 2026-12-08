// =============================================================================
// packages/userscript/src/index.ts — 油猴脚本入口（W3d-08 协议层先行）
//
// 本块范围：把协议层装配成 IIFE 入口，保证 esbuild 产物里已经带上
//   X-Plugin-Protocol-Version 与 /api/plugin/* 端点。
//
// 还没做的（同属 W3d-08 后半段，不在本块）：
//   · GM_getValue/GM_setValue 持久化 device token（**禁止 localStorage**）
//   · 授权页交互：打开 /plugin/authorize、claim-code 轮询（约 1.5s）、PKCE verifier 生成
//   · 洛谷/QOJ 页面适配与面板 UI、分页抓取、断点续传、5 分钟冷却与 6 小时自动同步
//
// 当前入口（bootstrap()）的副作用：无（不连网、不写 Cookie/localStorage、不碰 DOM）。
// =============================================================================

import { DEFAULT_API_ORIGIN, USERSCRIPT_VERSION } from "./config"
import { createPluginClient, type PluginClient, type PluginClientOptions } from "./protocol"

export * from "./protocol"
export { DEFAULT_API_ORIGIN, USERSCRIPT_VERSION }

/** 入口装配结果：下一块的 UI/GM_* 逻辑从这里取客户端与版本信息。 */
export interface UserscriptBootstrap {
  /** 实际使用的 API 基址（去掉末尾斜杠）。 */
  readonly apiOrigin: string
  /** 脚本版本（= package.json version，写进 banner 的 @version）。 */
  readonly version: string
  /** 协议版本（整数，请求头 X-Plugin-Protocol-Version）。 */
  readonly protocolVersion: number
  readonly client: PluginClient
}

let bootstrapped: UserscriptBootstrap | null = null

/**
 * 装配协议客户端（不发任何请求）。
 *
 * @param overrides 覆盖默认配置；下一块的 GM_* 设置面板用它注入自定义 API 基址与
 *                  GM_xmlhttpRequest 适配的 fetchImpl。
 */
export function bootstrap(overrides: Partial<PluginClientOptions> = {}): UserscriptBootstrap {
  const apiOrigin = overrides.baseUrl ?? DEFAULT_API_ORIGIN
  const client = createPluginClient({
    clientVersion: USERSCRIPT_VERSION,
    ...overrides,
    baseUrl: apiOrigin,
  })
  bootstrapped = {
    apiOrigin: client.baseUrl,
    version: USERSCRIPT_VERSION,
    protocolVersion: client.protocolVersion,
    client,
  }
  return bootstrapped
}

/** 读取当前装配结果；尚未装配时为 null（下一块的 UI 用它判断是否已完成初始化）。 */
export function getBootstrap(): UserscriptBootstrap | null {
  return bootstrapped
}

// IIFE 入口占位：先只装配协议层。UI 与 GM_* 逻辑下一块接在这里。
// 失败（例如构建期没注入 API 基址）会直接抛出，便于加载时立刻发现配置错误。
bootstrap()
