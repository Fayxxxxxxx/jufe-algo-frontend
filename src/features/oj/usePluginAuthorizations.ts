/**
 * 插件授权状态编排（W3e-02）。
 *
 * 关键约束（契约 + 08 §2.9）：
 * - create 返回的 claim_code **只出现一次**，不回填、不持久化、不写日志；
 * - 领取以 claim-code 轮询为主通道，所以页面要轮询「列表里是否已 ACTIVE」；
 * - 不假设插件已安装：文案一律「请在浏览器插件里完成」，并提供安装说明入口。
 */
import { computed, ref } from "vue"
import {
  createPluginAuthorization,
  revokePluginAuthorization,
  listPluginAuthorizations,
  type PluginAuthorization,
  type PluginAuthorizationGrant,
  type PluginPlatform,
} from "./api"
import { problemMessage } from "@/shared/api/problem"

export const usePluginAuthorizations = () => {
  const items = ref<PluginAuthorization[]>([])
  const loading = ref(true)
  const errorText = ref("")
  const forbidden = ref(false)

  /** 当前正在领取的授权（含一次性 claim_code，只存内存） */
  const grant = ref<PluginAuthorizationGrant | null>(null)
  const granting = ref(false)
  const grantError = ref("")

  const activeItems = computed(() => items.value.filter((item) => item.status === "ACTIVE"))
  const pendingItems = computed(() => items.value.filter((item) => item.status === "PENDING"))

  const load = async (): Promise<void> => {
    loading.value = true
    errorText.value = ""
    const result = await listPluginAuthorizations()
    loading.value = false
    if (result.problem) {
      items.value = []
      if (result.problem.status === 403) forbidden.value = true
      errorText.value = problemMessage(result.problem)
      return
    }
    forbidden.value = false
    items.value = result.data?.items ?? []
  }

  /** 发起授权：成功返回一次性 grant（含 claim_code），失败返回文案 */
  const create = async (platform: PluginPlatform): Promise<string> => {
    granting.value = true
    grantError.value = ""
    const result = await createPluginAuthorization(platform)
    granting.value = false
    if (result.problem) {
      if (result.problem.status === 403) forbidden.value = true
      grantError.value = problemMessage(result.problem)
      return grantError.value
    }
    grant.value = result.data
    await load()
    return ""
  }

  /** 关闭领取面板并清掉内存里的一次性 claim_code */
  const dismissGrant = (): void => {
    grant.value = null
    grantError.value = ""
  }

  const revoke = async (id: string): Promise<string> => {
    const result = await revokePluginAuthorization(id)
    if (result.problem) return problemMessage(result.problem)
    await load()
    return ""
  }

  /** 领取状态（列表里对应条目是否已 ACTIVE），用于轮询停条件 */
  const isClaimed = (authorizationId?: string | null): boolean => {
    if (!authorizationId) return false
    return items.value.some((item) => item.id === authorizationId && item.status === "ACTIVE")
  }

  return {
    items,
    activeItems,
    pendingItems,
    loading,
    errorText,
    forbidden,
    grant,
    granting,
    grantError,
    load,
    create,
    dismissGrant,
    revoke,
    isClaimed,
  }
}
