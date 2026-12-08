// =============================================================================
// packages/userscript/scripts/sim-entry.ts — 模拟脚本的打包入口（不进生产产物）
//
// 只 re-export 模拟脚本要驱动的真实模块；build.mjs 的正式入口仍是 src/index.ts。
// =============================================================================

export {
  PLUGIN_PROTOCOL_VERSION,
  PluginApiError,
  computePageDigest,
  createPluginClient,
  createRequestId,
  isSyncRestartExceeded,
  toUserMessage,
  type PluginClient,
  type PluginSyncRecord,
} from "../src/protocol"
export {
  AUTHORIZE_MESSAGE_CLAIM,
  AUTHORIZE_MESSAGE_PKCE,
  createAuthorizationFlow,
  createPkcePair,
  type AuthorizationFlow,
} from "../src/auth"
export {
  createInitialProgress,
  describeSyncError,
  normalizeAutoSyncHours,
  runSync,
  shouldAutoSync,
  type SyncContinuation,
  type SyncProgress,
} from "../src/sync"
export {
  OjPageError,
  buildOjRecordUrl,
  createOjPageSource,
  discoverOjAccount,
  parseLuoguRecordPage,
  parseQojRecordPage,
  luoguStatusToVerdict,
  qojVerdictFromText,
} from "../src/ojpages"
export { createMemoryStore, createTokenStore, isTokenExpired } from "../src/gm"
