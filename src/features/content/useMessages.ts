/**
 * 私信数据编排（W5-10）：会话列表 + 消息流（游标向上翻页）+ 发送 + 标记已读。
 *
 * 口径：
 * - 会话列表按 last_message_at DESC（后端排序），游标「加载更多」；
 * - 消息接口返回 created_at DESC（最新在前），页面按时间正序展示 —— 这里统一反转；
 * - 进入会话即 PATCH 标已读（幂等），成功后把该会话 unread_count 清零；
 * - 发送失败不吞错：返回中文文案，由页面把草稿还回输入框（回滚）。
 */
import { computed, ref } from "vue"
import {
  createConversation,
  listConversations,
  listMessages,
  markConversationRead,
  sendMessage,
  type ConversationReadReceipt,
  type ConversationSummary,
  type ConversationsPage,
  type Message,
  type MessagesPage,
} from "./api"
import { MESSAGE_MAX_LENGTH, MESSAGE_MIN_LENGTH } from "./format"
import { problemMessage } from "@/shared/api/problem"
import { hasNextPage, nextCursorOf } from "@/shared/utils/cursor"

/** 服务端最新在前，页面从旧到新读 */
const ascending = (items: Message[]): Message[] => items.slice().reverse()

export const useMessages = () => {
  /* ---------------- 会话列表 ---------------- */
  const conversations = ref<ConversationSummary[]>([])
  const conversationsPage = ref<ConversationsPage | null>(null)
  // 首屏默认 loading：避免挂载瞬间闪空态
  const listLoading = ref(true)
  const listLoadingMore = ref(false)
  const listError = ref("")
  /** 会话「加载更多」错误：不把已有列表整块换成错误态 */
  const listMoreError = ref("")

  const listHasNext = computed(() => hasNextPage(conversationsPage.value))

  const loadConversations = async (): Promise<void> => {
    listLoading.value = true
    listError.value = ""
    listMoreError.value = ""
    const result = await listConversations({ limit: 20 })
    listLoading.value = false
    if (result.problem) {
      conversations.value = []
      conversationsPage.value = null
      listError.value = problemMessage(result.problem)
      return
    }
    conversations.value = result.data?.items ?? []
    conversationsPage.value = result.data
  }

  const loadMoreConversations = async (): Promise<void> => {
    const cursor = nextCursorOf(conversationsPage.value)
    if (!cursor || listLoadingMore.value) return
    listLoadingMore.value = true
    listMoreError.value = ""
    const result = await listConversations({ limit: 20, cursor })
    listLoadingMore.value = false
    if (result.problem) {
      listMoreError.value = problemMessage(result.problem)
      return
    }
    conversations.value = [...conversations.value, ...(result.data?.items ?? [])]
    conversationsPage.value = result.data
  }

  /* ---------------- 当前会话 ---------------- */
  const selectedId = ref("")
  const selectedPeer = ref<ConversationSummary | null>(null)
  const messages = ref<Message[]>([])
  const messagesPage = ref<MessagesPage | null>(null)
  const messagesLoading = ref(false)
  const olderLoading = ref(false)
  const messagesError = ref("")
  /** 会话不存在/已删除（404）：页面给空态文案，而不是「加载失败」 */
  const messagesNotFound = ref(false)
  /** 翻更早消息的错误：保留已渲染的消息流，只在顶部提示 */
  const olderError = ref("")
  const readReceipt = ref<ConversationReadReceipt | null>(null)
  const readError = ref("")
  const sending = ref(false)
  const sendError = ref("")

  const hasOlder = computed(() => hasNextPage(messagesPage.value))

  const loadMessages = async (): Promise<void> => {
    if (!selectedId.value) return
    messagesLoading.value = true
    messagesError.value = ""
    messagesNotFound.value = false
    const result = await listMessages(selectedId.value, { limit: 30 })
    messagesLoading.value = false
    if (result.problem) {
      messages.value = []
      messagesPage.value = null
      if (result.problem.status === 404) {
        messagesNotFound.value = true
        return
      }
      messagesError.value = problemMessage(result.problem)
      return
    }
    messages.value = ascending(result.data?.items ?? [])
    messagesPage.value = result.data
  }

  /** 向上翻更早的消息：next 链接原样回传，新页插到最前面 */
  const loadOlder = async (): Promise<void> => {
    const cursor = nextCursorOf(messagesPage.value)
    if (!cursor || olderLoading.value) return
    olderLoading.value = true
    olderError.value = ""
    const result = await listMessages(selectedId.value, { limit: 30, cursor })
    olderLoading.value = false
    if (result.problem) {
      olderError.value = problemMessage(result.problem)
      return
    }
    messages.value = [...ascending(result.data?.items ?? []), ...messages.value]
    messagesPage.value = result.data
  }

  /** 标记已读（幂等）：成功后把会话未读数清零 */
  const markRead = async (): Promise<void> => {
    if (!selectedId.value) return
    readError.value = ""
    const result = await markConversationRead(selectedId.value)
    if (result.problem) {
      readError.value = problemMessage(result.problem)
      return
    }
    readReceipt.value = result.data
    const row = conversations.value.find((item) => item.id === selectedId.value)
    if (row) row.unread_count = result.data?.unread_count ?? 0
    if (selectedPeer.value) selectedPeer.value.unread_count = row?.unread_count ?? 0
  }

  /** 选中会话：清空旧消息 → 拉第一页 → 标已读 */
  const openConversation = async (summary: ConversationSummary): Promise<void> => {
    selectedId.value = summary.id
    selectedPeer.value = { ...summary }
    messages.value = []
    messagesPage.value = null
    messagesError.value = ""
    messagesNotFound.value = false
    olderError.value = ""
    readReceipt.value = null
    sendError.value = ""
    await loadMessages()
    await markRead()
  }

  const closeConversation = (): void => {
    selectedId.value = ""
    selectedPeer.value = null
    messages.value = []
    messagesPage.value = null
    messagesError.value = ""
    messagesNotFound.value = false
  }

  /** 发送：返回错误文案（空串 = 成功）；成功后把消息追加到当前会话 */
  const send = async (body: string): Promise<string> => {
    if (!selectedId.value) return "请先选择一个会话"
    const text = String(body ?? "").trim()
    if (text.length < MESSAGE_MIN_LENGTH) return "消息不能为空"
    if (text.length > MESSAGE_MAX_LENGTH) return "消息最多 " + MESSAGE_MAX_LENGTH + " 个字符"
    sending.value = true
    sendError.value = ""
    const result = await sendMessage(selectedId.value, { body: text })
    sending.value = false
    if (result.problem) {
      sendError.value = problemMessage(result.problem)
      return sendError.value
    }
    if (result.data) {
      messages.value = [...messages.value, result.data]
      const row = conversations.value.find((item) => item.id === selectedId.value)
      if (row) {
        row.last_message_at = result.data.created_at
        row.last_message_preview = text.slice(0, 80)
      }
    }
    return ""
  }

  /** 发起会话（get-or-create）：peer=self 直接拦下，不发请求（页面对应入口隐藏） */
  const startConversation = async (
    peerUserId: string,
    selfUserId?: string | null,
  ): Promise<string> => {
    const peer = String(peerUserId ?? "").trim()
    if (!peer) return "缺少会话对象"
    if (selfUserId && peer === selfUserId) return "不能给自己发私信"
    const result = await createConversation(peer)
    if (result.problem) return problemMessage(result.problem)
    if (!result.data) return "会话创建失败"
    await loadConversations()
    await openConversation(result.data)
    return ""
  }

  return {
    conversations,
    listLoading,
    listLoadingMore,
    listError,
    listMoreError,
    listHasNext,
    loadConversations,
    loadMoreConversations,
    selectedId,
    selectedPeer,
    messages,
    messagesLoading,
    olderLoading,
    messagesError,
    messagesNotFound,
    olderError,
    hasOlder,
    loadMessages,
    loadOlder,
    readReceipt,
    readError,
    markRead,
    openConversation,
    closeConversation,
    sending,
    sendError,
    send,
    startConversation,
  }
}
