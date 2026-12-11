/**
 * features/users 公共出口（pages 只允许 import 本文件）。
 */
export { default as ProfileAccountCard } from "./components/ProfileAccountCard.vue"
export { default as ProfileEnrollmentCard } from "./components/ProfileEnrollmentCard.vue"
export { default as ProfileActionsCard } from "./components/ProfileActionsCard.vue"
export { fetchUser, updateUsername } from "./api"
export type { UserDetail, ClassRef, UserPatchRequest, ApiResult } from "./api"
