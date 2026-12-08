/**
 * 群发数据编排（W5-10）：消息中心（received / sent + 游标加载更多 + 标记已读）
 * 与发送页（202 入队 → 按 Retry-After 轮询 scope=sent 观察投递）。
 *
 * 契约要点：
 * - scope=received 未读优先（后端 (read_at IS NULL) DESC, created_at DESC）；
 * - scope=sent 仅 staff（非 staff 403），read_at 恒为 null；
 * - 创建是 202 + Location + Retry-After，**不等投递完成**，客户端轮询 sent 列表找该 id；
 * - 429 限流 / 409 冲突要给可读提示，不静默重试。
 */
import { computed, onBeforeUnmount, ref } from "vue"
import {
  createBroadcast,
  listBroadcasts,
  markBroadcastRead,
  type Broadcast,
  type BroadcastInboxItem,
  type BroadcastsPage,
} from "./api"
import { BROADCAST_BODY_MAX, BROADCAST_TITLE_MAX, type BroadcastScope } from "./format"
import { problemMessage } from "@/shared/api/problem"
import { hasNextPage, nextCursorOf } from "@/shared/utils/cursor"

/** 消息中心：我收到的 / 我发出的 */
export const useBroadcastInbox = () => {
  const scope = ref<BroadcastScope>("received")
  const items = ref<BroadcastInboxItem[]>([])
  const page = ref<BroadcastsPage | null>(null)
  // 首屏默认 loading：避免挂载瞬间闪空态
  const loading = ref(true)
  const loadingMore = ref(false)
  const errorText = ref("")
  /** 加载更多的错误单独放：不把已有列表换成整块错误态 */
  const moreError = ref("")
  const forbidden = ref(false)
  const markingId = ref("")

  const hasNext = computed(() => hasNextPage(page.value))
  const unreadCount = computed(() => items.value.filter((item) => item.read_at === null).length)

  const load = async (): Promise<void> => {
    loading.value = true
    errorText.value = ""
    moreError.value = ""
    const result = await listBroadcasts({ scope: scope.value, limit: 20 })
    loading.value = false
    if (result.problem) {
      items.value = []
      page.value = null
      if (result.problem.status === 403) {
        forbidden.value = true
        return
      }
      errorText.value = problemMessage(result.problem)
      return
    }
    forbidden.value = false
    items.value = result.data?.items ?? []
    page.value = result.data
  }

  const loadMore = async (): Promise<void> => {
    const cursor = nextCursorOf(page.value)
    if (!cursor || loadingMore.value) return
    loadingMore.value = true
    moreError.value = ""
    const result = await listBroadcasts({ scope: scope.value, limit: 20, cursor })
    loadingMore.value = false
    if (result.problem) {
      moreError.value = problemMessage(result.problem)
      return
    }
    items.value = [...items.value, ...(result.data?.items ?? [])]
    page.value = result.data
  }

  /** 切换范围（sent 只对 staff 开放；调用方负责隐藏入口） */
  const switchScope = async (next: BroadcastScope): Promise<void> => {
    if (scope.value === next) return
    scope.value = next
    items.value = []
    page.value = null
    await load()
  }

  /** 标记已读：成功后把该行 read_at 更新（未读优先排序由下次加载保证） */
  const markRead = async (id: string): Promise<string> => {
    if (markingId.value) return ""
    markingId.value = id
    const result = await markBroadcastRead(id)
    markingId.value = ""
    if (result.problem) return problemMessage(result.problem)
    const row = items.value.find((item) => item.id === id)
    if (row) row.read_at = result.data?.read_at ?? new Date().toISOString()
    return ""
  }

  return {
    scope,
    items,
    page,
    loading,
    loadingMore,
    errorText,
    moreError,
    forbidden,
    markingId,
    hasNext,
    unreadCount,
    load,
    loadMore,
    switchScope,
    markRead,
  }
}

/** 发送群发：202 → 展示「已进入发送队列」→ 轮询 scope=sent 找该 id */
export const useBroadcastCompose = (options: { maxPolls?: number } = {}) => {
  const maxPolls = options.maxPolls ?? 20

  const title = ref("")
  const body = ref("")
  const submitting = ref(false)
  const errorText = ref("")
  const titleError = ref("")
  const bodyError = ref("")
  const forbidden = ref(false)

  /** 202 返回的群发记录（null = 还没提交成功） */
  const queued = ref<Broadcast | null>(null)
  const retryAfter = ref(5)
  const delivered = ref(false)
  const polling = ref(false)
  const pausedByHidden = ref(false)
  const pollError = ref("")
  const polls = ref(0)

  let timer: ReturnType<typeof setTimeout> | null = null
  let visibilityBound = false

  const clearTimer = (): void => {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }

  const isHidden = (): boolean =>
    typeof document !== "undefined" &&
    (document.hidden === true || document.visibilityState === "hidden")

  const stopPolling = (): void => {
    clearTimer()
    polling.value = false
    pausedByHidden.value = false
  }

  const schedule = (): void => {
    clearTimer()
    if (!polling.value) return
    if (isHidden()) {
      pausedByHidden.value = true
      return
    }
    timer = setTimeout(
      () => {
        void tick()
      },
      Math.max(1, retryAfter.value) * 1000,
    )
  }

  const tick = async (): Promise<void> => {
    if (!polling.value || !queued.value) return
    if (isHidden()) {
      pausedByHidden.value = true
      return
    }
    if (polls.value >= maxPolls) {
      stopPolling()
      pollError.value = "轮询次数已达上限，请稍后到消息中心「我发出的」确认投递结果。"
      return
    }
    polls.value += 1
    const result = await listBroadcasts({ scope: "sent", limit: 20 })
    if (result.problem) {
      stopPolling()
      pollError.value = problemMessage(result.problem)
      return
    }
    const found = (result.data?.items ?? []).find((item) => item.id === queued.value?.id)
    if (found) {
      delivered.value = true
      stopPolling()
      return
    }
    schedule()
  }

  const bindVisibility = (): void => {
    if (visibilityBound || typeof document === "undefined") return
    document.addEventListener("visibilitychange", onVisibilityChange)
    visibilityBound = true
  }

  const onVisibilityChange = (): void => {
    if (!polling.value) return
    if (isHidden()) {
      clearTimer()
      pausedByHidden.value = true
      return
    }
    pausedByHidden.value = false
    void tick()
  }

  const unbindVisibility = (): void => {
    if (!visibilityBound || typeof document === "undefined") return
    document.removeEventListener("visibilitychange", onVisibilityChange)
    visibilityBound = false
  }

  /** 开始轮询投递状态（先立即查一次，之后按 Retry-After） */
  const startPolling = (): void => {
    if (!queued.value) return
    polling.value = true
    polls.value = 0
    pollError.value = ""
    bindVisibility()
    void tick()
  }

  const validate = (): boolean => {
    titleError.value = ""
    bodyError.value = ""
    const trimmedTitle = title.value.trim()
    const trimmedBody = body.value.trim()
    if (!trimmedTitle) {
      titleError.value = "标题不能为空"
    } else if (trimmedTitle.length > BROADCAST_TITLE_MAX) {
      titleError.value = "标题最多 " + BROADCAST_TITLE_MAX + " 个字符"
    }
    if (!trimmedBody) {
      bodyError.value = "正文不能为空"
    } else if (trimmedBody.length > BROADCAST_BODY_MAX) {
      bodyError.value = "正文最多 " + BROADCAST_BODY_MAX + " 个字符"
    }
    return !titleError.value && !bodyError.value
  }

  /** 提交：返回错误文案（空串 = 已 202 入队） */
  const submit = async (): Promise<string> => {
    errorText.value = ""
    if (!validate()) return "请先修正表单里的错误"
    submitting.value = true
    const result = await createBroadcast({
      title: title.value.trim(),
      body: body.value.trim(),
    })
    submitting.value = false
    if (result.problem) {
      if (result.problem.status === 403) {
        forbidden.value = true
        return problemMessage(result.problem)
      }
      errorText.value = problemMessage(result.problem)
      return errorText.value
    }
    queued.value = result.data
    retryAfter.value = result.retryAfter
    delivered.value = false
    startPolling()
    return ""
  }

  /** 再发一条：清空表单与轮询态（不重新加载页面） */
  const reset = (): void => {
    stopPolling()
    queued.value = null
    delivered.value = false
    pollError.value = ""
    title.value = ""
    body.value = ""
    titleError.value = ""
    bodyError.value = ""
    errorText.value = ""
  }

  onBeforeUnmount(() => {
    stopPolling()
    unbindVisibility()
  })

  return {
    title,
    body,
    submitting,
    errorText,
    titleError,
    bodyError,
    forbidden,
    queued,
    retryAfter,
    delivered,
    polling,
    pausedByHidden,
    pollError,
    polls,
    validate,
    submit,
    reset,
    stopPolling,
  }
}
