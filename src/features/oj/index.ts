/**
 * features/oj 公共出口（pages 只允许 import 本文件）。
 * 域边界：OJ 绑定（OJI）+ 插件授权（OJI）；统计展示在 features/stats。
 */
export { default as OjAccountTable } from "./components/OjAccountTable.vue"
export { default as OjBindDialog } from "./components/OjBindDialog.vue"
export { default as SyncStatePanel } from "./components/SyncStatePanel.vue"
export { default as PluginAuthorizationList } from "./components/PluginAuthorizationList.vue"
export { default as PluginGrantPanel } from "./components/PluginGrantPanel.vue"
export { default as PluginAuthorizePanel } from "./components/PluginAuthorizePanel.vue"
export { useOjAccounts } from "./useOjAccounts"
export { useSyncState } from "./useSyncState"
export { usePluginAuthorizations } from "./usePluginAuthorizations"
export {
  PLATFORM_META,
  PLUGIN_PLATFORMS,
  platformMetaOf,
  pluginPlatformLabel,
  syncStatusText,
  syncStatusTone,
  syncModeText,
  isSyncing,
  authStatusText,
  authStatusTone,
  checkOjUsername,
  type PlatformMeta,
} from "./constants"
export {
  listOjAccounts,
  createOjAccount,
  updateOjAccount,
  deleteOjAccount,
  getOjAccountSyncState,
  listPluginAuthorizations,
  createPluginAuthorization,
  revokePluginAuthorization,
  type OJAccount,
  type OJAccountList,
  type SyncState,
  type SyncStatus,
  type SyncMode,
  type Platform,
  type PluginAuthorization,
  type PluginAuthorizationGrant,
  type PluginPlatform,
  type ApiResult,
} from "./api"
