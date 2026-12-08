/**
 * features/admin-roster 公共出口
 */
export { default as RosterUploadCard } from "./components/RosterUploadCard.vue"
export { default as RosterDiffPanel } from "./components/RosterDiffPanel.vue"
export { default as RosterBatchList } from "./components/RosterBatchList.vue"
export { useRosterBatches } from "./useRosterBatches"
export { parseRosterDiff } from "./diff"
export {
  listRosterImports,
  uploadRoster,
  getRosterImport,
  commitRosterImport,
  downloadRosterTemplate,
} from "./api"
export type {
  RosterImport,
  RosterImportsPage,
  RosterBatchKind,
  RosterQuery,
  ApiResult,
} from "./api"
