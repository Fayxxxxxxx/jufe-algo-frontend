<template>
  <section class="page">
    <header class="page-h">
      <div>
        <h1 class="h1">私信</h1>
        <p class="sub">会话按最后消息时间排序；进入会话自动标已读，消息用游标向上翻页。</p>
      </div>
      <div class="acts">
        <AppButton
          size="sm"
          :disabled="listLoading"
          data-testid="messages-refresh"
          @click="refreshAll"
          >刷新</AppButton
        >
      </div>
    </header>

    <p v-if="notice" class="note-box" data-testid="messages-notice">{{ notice }}</p>

    <div class="msgs" :class="{ 'has-selected': Boolean(selectedId) }">
      <aside class="card conv-card">
        <div class="card-h">
          <div class="card-t">会话</div>
          <div class="r">
            <span v-if="listLoading" class="spin" aria-hidden="true"></span>
          </div>
        </div>
        <div class="card-b">
          <ErrorState
            v-if="listError && !listLoading"
            title="会话列表加载失败"
            :message="listError"
            @retry="loadConversations"
          />
          <LoadingState
            v-else-if="listLoading && !conversations.length"
            title="正在读取会话"
            subtitle=""
            :height="100"
          />
          <EmptyState
            v-else-if="!conversations.length"
            title="还没有私信"
            description="其他同学或助教发来消息后会出现在这里"
            icon="inbox"
          />
          <template v-else>
            <ul class="conv-list">
              <li v-for="item in conversations" :key="item.id">
                <a
                  href="#"
                  class="conv"
                  :class="{ on: item.id === selectedId }"
                  :data-testid="'conv-' + item.id"
                  @click.prevent="open(item)"
                >
                  <LongText class="peer" :text="item.peer_name" />
                  <span
                    v-if="item.unread_count > 0"
                    class="dot-badge"
                    :data-testid="'conv-unread-' + item.id"
                    >{{ item.unread_count }}</span
                  >
                  <span class="prev">{{
                    item.last_message_preview
                      ? previewText(item.last_message_preview)
                      : "还没有消息"
                  }}</span>
                  <span class="tm num">{{
                    item.last_message_at ? formatConversationTime(item.last_message_at) : "—"
                  }}</span>
                </a>
              </li>
            </ul>
            <div v-if="listHasNext || listMoreError" class="more">
              <p v-if="listMoreError" class="bad">{{ listMoreError }}</p>
              <AppButton
                size="sm"
                :disabled="listLoadingMore"
                data-testid="conv-more"
                @click="loadMoreConversations"
                >{{ listLoadingMore ? "加载中…" : "加载更多会话" }}</AppButton
              >
            </div>
          </template>
        </div>
      </aside>

      <section class="card thread-card">
        <template v-if="selectedPeer">
          <div class="card-h">
            <AppButton
              size="sm"
              variant="ghost"
              class="back"
              data-testid="thread-back"
              @click="closeThread"
              >← 返回</AppButton
            >
            <div class="card-t">{{ selectedPeer.peer_name }}</div>
            <div class="r">
              <span v-if="readError" class="bad">{{ readError }}</span>
              <span v-else-if="readReceipt && readReceipt.read > 0" class="muted num"
                >已读 {{ readReceipt.read }} 条</span
              >
            </div>
          </div>
          <div class="card-b thread-body">
            <EmptyState
              v-if="messagesNotFound"
              title="会话不存在或已被删除"
              description="对方账号可能已注销，或这个链接已失效"
              icon="search"
            >
              <AppButton
                variant="primary"
                size="sm"
                data-testid="thread-missing-back"
                @click="closeThread"
                >返回会话列表</AppButton
              >
            </EmptyState>
            <ErrorState
              v-else-if="messagesError"
              title="消息加载失败"
              :message="messagesError"
              @retry="loadMessages"
            />
            <template v-else>
              <div
                ref="threadEl"
                class="thread"
                role="group"
                aria-label="消息列表（可键盘滚动）"
                tabindex="0"
                data-testid="thread"
              >
                <div class="thread-top">
                  <span v-if="olderError" class="bad">{{ olderError }}</span>
                  <AppButton
                    v-if="hasOlder"
                    size="sm"
                    :disabled="olderLoading"
                    data-testid="thread-older"
                    @click="loadOlderThenScroll"
                    >{{ olderLoading ? "加载中…" : "加载更早的消息" }}</AppButton
                  >
                  <span v-else class="muted">没有更早的消息了</span>
                </div>
                <LoadingState
                  v-if="messagesLoading && !messages.length"
                  title="正在读取消息"
                  subtitle=""
                  :height="100"
                />
                <EmptyState
                  v-else-if="!messages.length"
                  title="还没有消息"
                  description="发第一条消息打个招呼吧"
                  icon="inbox"
                  compact
                />
                <ul v-else class="bubbles">
                  <li
                    v-for="message in messages"
                    :key="message.id"
                    class="bubble"
                    :class="{ mine: isMine(message) }"
                  >
                    <div class="body">{{ message.body }}</div>
                    <div class="meta num">
                      {{ formatDateTime(message.created_at) }}
                      <template v-if="isMine(message) && message.read_at"> · 已读</template>
                    </div>
                  </li>
                </ul>
              </div>
              <form class="composer" @submit.prevent="submitMessage">
                <textarea
                  class="inp draft"
                  rows="3"
                  maxlength="2000"
                  :value="draft"
                  :disabled="sending"
                  placeholder="输入消息（1..2000 字）"
                  data-testid="composer-input"
                  @input="onDraft"
                ></textarea>
                <div class="composer-foot">
                  <span class="muted num">{{ draft.length }} / 2000</span>
                  <span v-if="sendError" class="bad" data-testid="send-error">{{ sendError }}</span>
                  <span v-else class="muted">发送失败时草稿会保留在输入框</span>
                  <AppButton
                    type="submit"
                    variant="primary"
                    size="sm"
                    :disabled="sending || !draft.trim()"
                    data-testid="send"
                    @click="submitMessage"
                    >{{ sending ? "发送中…" : "发送" }}</AppButton
                  >
                </div>
              </form>
            </template>
          </div>
        </template>
        <div v-else class="card-b">
          <EmptyState
            title="选择一个会话"
            description="在左侧点选一个会话，查看消息并回复"
            icon="inbox"
          />
        </div>
      </section>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 私信（W5-10，/messages）。
 *
 * - 左会话列表（peer 名 / 预览 / 未读数）+ 右消息流（游标向上翻页）+ 输入框；
 * - 进入会话 PATCH 标已读，成功后该会话未读数清零；
 * - 发送成功追加消息并滚到底；失败**把草稿还回输入框**（不做乐观假消息）；
 * - 不能给自己发：peer=self 时入口隐藏，不发 POST /api/conversations；
 * - 支持 ?peer=<userId> 直达（get-or-create），空态/错误态齐全。
 */
import { nextTick, onMounted, ref } from "vue"
import { useRoute } from "vue-router"
import {
  formatConversationTime,
  formatDateTime,
  previewText,
  useMessages,
  type ConversationSummary,
  type Message,
} from "@/features/content"
import { useAuthStore } from "@/shared/stores/auth"
import AppButton from "@/shared/ui/AppButton.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"

const auth = useAuthStore()
const route = useRoute()

const {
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
  openConversation,
  closeConversation,
  sending,
  sendError,
  send,
  startConversation,
} = useMessages()

const draft = ref("")
const notice = ref("")
const threadEl = ref<HTMLElement | null>(null)

const isMine = (message: Message): boolean => {
  const selfId = auth.user?.id ?? ""
  return Boolean(selfId) && message.sender_id === selfId
}

const scrollToBottom = async (): Promise<void> => {
  await nextTick()
  const element = threadEl.value
  if (element) element.scrollTop = element.scrollHeight
}

const open = async (summary: ConversationSummary): Promise<void> => {
  await openConversation(summary)
  await scrollToBottom()
}

const closeThread = (): void => {
  closeConversation()
}

const loadOlderThenScroll = async (): Promise<void> => {
  const element = threadEl.value
  const previousHeight = element ? element.scrollHeight : 0
  const previousTop = element ? element.scrollTop : 0
  await loadOlder()
  await nextTick()
  // 保持视口位置：补回新增内容的高度差（happy-dom 下为 0，不做特殊处理）
  if (element) element.scrollTop = previousTop + (element.scrollHeight - previousHeight)
}

const onDraft = (event: Event): void => {
  draft.value = (event.target as HTMLTextAreaElement).value
}

const submitMessage = async (): Promise<void> => {
  if (sending.value) return
  const text = draft.value.trim()
  if (!text) return
  // 乐观清空，失败再还回（防止重复提交 / 连点）
  const saved = draft.value
  draft.value = ""
  const message = await send(text)
  if (message) {
    draft.value = saved
    return
  }
  await scrollToBottom()
}

const refreshAll = async (): Promise<void> => {
  await loadConversations()
  if (selectedId.value) {
    await loadMessages()
    await scrollToBottom()
  }
}

/** /messages/:conversationId 深链：从已加载会话里选中；找不到按「不存在/无权限」提示（不泄露存在性） */
const handleConversationParam = async (): Promise<void> => {
  const param = typeof route.params.conversationId === "string" ? route.params.conversationId : ""
  if (!param) return
  const summary = conversations.value.find((item) => item.id === param)
  if (!summary) {
    notice.value = "会话不存在或无权查看（可能已被删除）"
    return
  }
  await open(summary)
}

/** ?peer=<userId> 直达会话：peer=self 时不发请求（入口隐藏语义） */
const handlePeerQuery = async (): Promise<void> => {
  const peer = typeof route.query.peer === "string" ? route.query.peer : ""
  if (!peer) return
  const selfId = auth.user?.id ?? ""
  if (selfId && peer === selfId) {
    notice.value = "不能给自己发私信"
    return
  }
  const message = await startConversation(peer, selfId)
  if (message) {
    notice.value = message
    return
  }
  await scrollToBottom()
}

onMounted(async () => {
  await loadConversations()
  await handleConversationParam()
  await handlePeerQuery()
})
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.page-h {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.h1 {
  margin: 0 0 4px;
  font-size: 20px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}
.sub {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
.acts {
  display: flex;
  gap: 8px;
}
.note-box {
  margin: 0;
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card-2);
  color: var(--ink-2);
  font-size: 12px;
}
.msgs {
  display: grid;
  grid-template-columns: 300px minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}
.conv-card,
.thread-card {
  min-width: 0;
}
.conv-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.conv {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-areas:
    "peer badge"
    "prev time";
  align-items: center;
  gap: 2px 8px;
  padding: 8px;
  border-radius: var(--r-ctl);
  color: inherit;
  text-decoration: none;
  min-width: 0;
}
.conv:hover {
  background: var(--card-2);
}
.conv.on {
  background: var(--accent-soft);
}
.peer {
  grid-area: peer;
  min-width: 0;
  font-size: 13px;
  font-weight: var(--fw-medium);
  color: var(--ink);
}
.dot-badge {
  grid-area: badge;
  justify-self: end;
  min-width: 18px;
  height: 18px;
  padding: 0 6px;
  border-radius: var(--r-pill);
  background: var(--bad);
  color: var(--primary-ink);
  font-size: 11px;
  font-weight: var(--fw-bold);
  font-variant-numeric: tabular-nums;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.prev {
  grid-area: prev;
  min-width: 0;
  font-size: 12px;
  color: var(--ink-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tm {
  grid-area: time;
  justify-self: end;
  font-size: 11px;
  color: var(--ink-3);
  white-space: nowrap;
}
.more {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding-top: 12px;
}
.thread-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-top: 12px;
}
.thread {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 160px;
  max-height: 420px;
  overflow-y: auto;
}
.thread-top {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}
.bubbles {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.bubble {
  max-width: 78%;
  align-self: flex-start;
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.bubble.mine {
  align-self: flex-end;
  align-items: flex-end;
}
.body {
  padding: 8px 12px;
  border-radius: 10px;
  background: var(--card-2);
  color: var(--ink);
  font-size: 13px;
  line-height: 1.7;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.bubble.mine .body {
  background: var(--accent-soft);
}
.meta {
  font-size: 11px;
  color: var(--ink-3);
}
.composer {
  display: flex;
  flex-direction: column;
  gap: 8px;
  border-top: 1px solid var(--line-soft);
  padding-top: 12px;
}
.draft {
  height: auto;
  min-height: 72px;
  padding: 8px 12px;
  line-height: 1.7;
  resize: vertical;
}
.composer-foot {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.composer-foot .app-button {
  margin-left: auto;
}
.bad {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
}
.back {
  display: none;
}
@media (max-width: 860px) {
  .msgs {
    grid-template-columns: 1fr;
  }
  .msgs.has-selected .conv-card {
    display: none;
  }
  .msgs:not(.has-selected) .thread-card {
    display: none;
  }
  .back {
    display: inline-flex;
  }
}
</style>
