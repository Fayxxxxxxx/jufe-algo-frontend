/**
 * features/admin-classes 公共出口
 */
export { default as AdminClassesTable } from "./components/AdminClassesTable.vue"
export { default as ClassFormDialog } from "./components/ClassFormDialog.vue"
export { default as ClassMembersDialog } from "./components/ClassMembersDialog.vue"
export { default as ClassMergeDialog } from "./components/ClassMergeDialog.vue"
export { useAdminClasses } from "./useAdminClasses"
export {
  listClasses,
  createClass,
  patchClass,
  archiveClass,
  listClassMembers,
  mergeClasses,
} from "./api"
export type {
  AdminClass,
  AdminClassesPage,
  ClassCreateRequest,
  ClassPatchRequest,
  ClassMergeRequest,
  ClassMergeResponse,
  ClassMembersPage,
  ClassesQuery,
  ApiResult,
} from "./api"
