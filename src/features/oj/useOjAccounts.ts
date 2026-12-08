/**
 * OJ 绑定页数据编排（W3e-01/02）：列表 + 绑定/换绑/解绑 + 五态。
 *
 * 只做数据；Toast/路由由页面决定。
 */
import { computed, ref } from "vue"
import {
  createOjAccount,
  deleteOjAccount,
  listOjAccounts,
  updateOjAccount,
  type OJAccount,
  type Platform,
} from "./api"
import { PLATFORM_META } from "./constants"
import { problemMessage } from "@/shared/api/problem"

export const useOjAccounts = () => {
  const accounts = ref<OJAccount[]>([])
  const loading = ref(true)
  const errorText = ref("")
  const forbidden = ref(false)

  /** 按 6 平台固定顺序排列（未绑定的平台也要出现，方便学生知道还有哪些可绑） */
  const rows = computed(() =>
    PLATFORM_META.map((meta) => ({
      meta,
      account: accounts.value.find((item) => item.platform === meta.platform) ?? null,
    })),
  )

  const boundCount = computed(() => accounts.value.length)

  const load = async (): Promise<void> => {
    loading.value = true
    errorText.value = ""
    const result = await listOjAccounts()
    loading.value = false
    if (result.problem) {
      accounts.value = []
      if (result.problem.status === 403) forbidden.value = true
      errorText.value = problemMessage(result.problem)
      return
    }
    forbidden.value = false
    accounts.value = result.data?.items ?? []
  }

  /** 绑定；返回错误文案（空串 = 成功） */
  const bind = async (platform: Platform, username: string): Promise<string> => {
    const result = await createOjAccount({ platform, username })
    if (result.problem) {
      if (result.problem.status === 403) forbidden.value = true
      return problemMessage(result.problem)
    }
    await load()
    return ""
  }

  /** 换绑（绑定版本 +1，服务端可抓平台会重跑全量） */
  const rebind = async (id: string, username: string): Promise<string> => {
    const result = await updateOjAccount(id, { username })
    if (result.problem) return problemMessage(result.problem)
    await load()
    return ""
  }

  /** 解绑（同事务清同步态与该平台数据） */
  const unbind = async (id: string): Promise<string> => {
    const result = await deleteOjAccount(id)
    if (result.problem) return problemMessage(result.problem)
    await load()
    return ""
  }

  return { accounts, rows, boundCount, loading, errorText, forbidden, load, bind, rebind, unbind }
}
