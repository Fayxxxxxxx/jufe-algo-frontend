/**
 * 内容域未读红点（W5-10）：**供壳（f-shell）顶栏/侧栏红点使用**，不在页面里自造轮询。
 *
 * 口径（契约 GET /api/content/unread-counts）：
 * - messages：receiver=me 且 read_at IS NULL 的私信数；
 * - broadcasts：user_id=me 且 read_at IS NULL 的群发投递数；
 * - total = messages + broadcasts（服务端实时计数，前端只展示）。
 *
 * 轮询策略：
 * - 默认 60s 拉一次；组件卸载自动停；
 * - document.hidden（切后台/最小化）时暂停，回到可见立即刷新一次再继续；
 * - 对外提供 refresh()（页面/壳在发送、标已读后可主动校正红点）。
 */
import { computed, getCurrentInstance, onBeforeUnmount, onMounted, ref } from "vue"
import { getContentUnreadCounts, type ContentUnreadCounts } from "./api"
import { problemMessage } from "@/shared/api/problem"

export interface UseUnreadCountsOptions {
  /** 轮询间隔（毫秒），默认 60000；小于 1000 按 1000 处理 */
  intervalMs?: number
  /** 组件内使用时是否挂载后自动开始（默认 true；测试可直接 start()） */
  autoStart?: boolean
}

const ZERO: ContentUnreadCounts = { messages: 0, broadcasts: 0, total: 0 }

export const useUnreadCounts = (options: UseUnreadCountsOptions = {}) => {
  const intervalMs = Math.max(1000, options.intervalMs ?? 60_000)
  const autoStart = options.autoStart !== false

  const counts = ref<ContentUnreadCounts>({ ...ZERO })
  const loading = ref(false)
  const errorText = ref("")
  const started = ref(false)
  const pausedByHidden = ref(false)

  let timer: ReturnType<typeof setTimeout> | null = null
  let visibilityBound = false

  const messages = computed(() => counts.value.messages)
  const broadcasts = computed(() => counts.value.broadcasts)
  const total = computed(() => counts.value.total)
  const hasUnread = computed(() => counts.value.total > 0)

  const clearTimer = (): void => {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }

  const isHidden = (): boolean =>
    typeof document !== "undefined" &&
    (document.hidden === true || document.visibilityState === "hidden")

  /** 拉一次未读数（页面在标已读/发消息后也可以直接调） */
  const refresh = async (): Promise<void> => {
    loading.value = true
    const result = await getContentUnreadCounts()
    loading.value = false
    if (result.problem) {
      errorText.value = problemMessage(result.problem)
      return
    }
    errorText.value = ""
    const data = result.data
    counts.value = {
      messages: Math.max(0, Number(data?.messages) || 0),
      broadcasts: Math.max(0, Number(data?.broadcasts) || 0),
      total: Math.max(0, Number(data?.total) || 0),
    }
  }

  const schedule = (): void => {
    clearTimer()
    if (!started.value) return
    if (isHidden()) {
      pausedByHidden.value = true
      return
    }
    timer = setTimeout(() => {
      void tick()
    }, intervalMs)
  }

  const tick = async (): Promise<void> => {
    if (!started.value) return
    if (isHidden()) {
      pausedByHidden.value = true
      return
    }
    await refresh()
    schedule()
  }

  const onVisibilityChange = (): void => {
    if (!started.value) return
    if (isHidden()) {
      clearTimer()
      pausedByHidden.value = true
      return
    }
    pausedByHidden.value = false
    void tick()
  }

  const bindVisibility = (): void => {
    if (visibilityBound || typeof document === "undefined") return
    document.addEventListener("visibilitychange", onVisibilityChange)
    visibilityBound = true
  }

  const unbindVisibility = (): void => {
    if (!visibilityBound || typeof document === "undefined") return
    document.removeEventListener("visibilitychange", onVisibilityChange)
    visibilityBound = false
  }

  /** 开始轮询（立即拉一次） */
  const start = (): void => {
    if (started.value) return
    started.value = true
    bindVisibility()
    void tick()
  }

  const stop = (): void => {
    started.value = false
    pausedByHidden.value = false
    clearTimer()
    unbindVisibility()
  }

  // 直接在组件 setup 里使用时自动启停；纯函数测试（无组件实例）手动 start()
  if (getCurrentInstance()) {
    onMounted(() => {
      if (autoStart) start()
    })
    onBeforeUnmount(stop)
  }

  return {
    counts,
    messages,
    broadcasts,
    total,
    hasUnread,
    loading,
    errorText,
    started,
    pausedByHidden,
    refresh,
    start,
    stop,
  }
}
