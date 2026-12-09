<template>
  <section class="page">
    <header class="page-h">
      <div>
        <h1 class="h1">消息中心</h1>
        <p class="sub">群发消息未读优先；点开条目看全文并自动标已读。</p>
      </div>
      <div class="acts">
        <div class="seg-tabs" role="group" aria-label="群发范围筛选">
          <button
            type="button"
            class="t"
            :class="{ on: scope === 'received' }"
            data-testid="tab-received"
            @click="changeScope('received')"
          >
            我收到的
          </button>
          <button
            v-if="auth.isStaff"
            type="button"
            class="t"
            :class="{ on: scope === 'sent' }"
            data-testid="tab-sent"
            @click="changeScope('sent')"
          >
            我发出的
          </button>
        </div>
        <AppButton
          v-if="auth.isStaff"
          size="sm"
          variant="primary"
          data-testid="broadcast-compose"
          @click="goCompose"
          >发送群发</AppButton
        >
        <AppButton size="sm" :disabled="loading" data-testid="notifications-refresh" @click="load"
          >刷新</AppButton
        >
      </div>
    </header>

    <NoPermission v-if="forbidden" description="当前账号无权查看这个范围的消息。">
      <AppButton @click="goHome">回首页</AppButton>
      <AppButton variant="primary" @click="goMessages">去私信</AppButton>
    </NoPermission>

    <ErrorState
      v-else-if="errorText && !loading"
      title="消息中心加载失败"
      :message="errorText"
      @retry="load"
    />

    <div v-else class="card">
      <div class="card-h">
        <div class="card-t">{{ scope === "received" ? "我收到的群发" : "我发出的群发" }}</div>
        <div class="card-s">
          <template v-if="scope === 'received'">未读 {{ unreadCount }} 条（已加载范围内）</template>
          <template v-else>仅 staff 可见 · 投递进度用「刷新」观察</template>
        </div>
        <div class="r">
          <span v-if="loading" class="spin" aria-hidden="true"></span>
        </div>
      </div>
      <div class="card-b">
        <LoadingState
          v-if="loading && !items.length"
          title="正在读取消息中心"
          subtitle=""
          :height="120"
        />
        <EmptyState
          v-else-if="!items.length"
          :title="scope === 'received' ? '还没有收到群发消息' : '你还没有发出过群发'"
          :description="
            scope === 'received'
              ? '助教、管理员或教师群发消息后会出现在这里'
              : '去「发送群发」发布第一条消息'
          "
          icon="inbox"
        >
          <AppButton
            v-if="auth.isStaff && scope === 'sent'"
            variant="primary"
            size="sm"
            @click="goCompose"
            >发送群发</AppButton
          >
        </EmptyState>
        <template v-else>
          <ul class="blist">
            <li v-for="item in items" :key="item.id" class="bitem" data-testid="bc-item">
              <a
                href="#"
                class="bhead"
                :class="{ unread: scope === 'received' && item.read_at === null }"
                :data-testid="'bc-' + item.id"
                @click.prevent="toggle(item)"
              >
                <span class="btitle">{{ item.title }}</span>
                <span
                  v-if="scope === 'received' && item.read_at === null"
                  class="st bad"
                  data-testid="bc-unread"
                  >未读</span
                >
                <span class="btime muted num">{{ formatDateTime(item.created_at) }}</span>
              </a>
              <div class="bmeta muted">
                {{ item.author_name }}
                <template v-if="scope === 'received' && item.read_at">
                  · 已读于 {{ formatDateTime(item.read_at) }}
                </template>
              </div>
              <div v-if="expandedId === item.id" class="bbody" data-testid="bc-body">
                <MarkdownView :markdown="item.body" empty-text="这条群发没有正文" />
                <div v-if="scope === 'received'" class="bact">
                  <span v-if="item.read_at" class="muted">已读</span>
                  <AppButton
                    v-else
                    size="sm"
                    :disabled="markingId === item.id"
                    data-testid="bc-mark"
                    @click.stop="markReadItem(item)"
                    >{{ markingId === item.id ? "标记中…" : "标记已读" }}</AppButton
                  >
                </div>
              </div>
            </li>
          </ul>
          <div v-if="hasNext || moreError" class="more">
            <p v-if="moreError" class="bad">{{ moreError }}</p>
            <AppButton size="sm" :disabled="loadingMore" data-testid="bc-more" @click="loadMore">{{
              loadingMore ? "加载中…" : "加载更多"
            }}</AppButton>
          </div>
        </template>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 消息中心（W5-10，/messages/notifications）。
 *
 * - GET /api/broadcasts?scope=received（缺省）：投递给我的群发，未读优先（后端排序）；
 * - staff 额外有「我发出的」Tab（scope=sent；非 staff 该入口隐藏，后端仍会 403 兜底）；
 * - 点开条目展示 Markdown 全文（shared MarkdownView 已清洗），未读时自动 PATCH 标已读；
 * - 游标「加载更多」，不猜 total。
 */
import { onMounted, ref } from "vue"
import { useRouter } from "vue-router"
import {
  formatDateTime,
  useBroadcastInbox,
  type BroadcastInboxItem,
  type BroadcastScope,
} from "@/features/content"
import { useAuthStore } from "@/shared/stores/auth"
import AppButton from "@/shared/ui/AppButton.vue"
import MarkdownView from "@/shared/ui/markdown/MarkdownView.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import { toast } from "@/shared/utils/toast"

const auth = useAuthStore()
const router = useRouter()

const {
  scope,
  items,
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
} = useBroadcastInbox()

const expandedId = ref("")

const goCompose = (): void => {
  void router.push("/broadcasts/new")
}

const goMessages = (): void => {
  void router.push("/messages")
}

const goHome = (): void => {
  void router.push("/")
}

const changeScope = async (next: BroadcastScope): Promise<void> => {
  expandedId.value = ""
  await switchScope(next)
}

const toggle = async (item: BroadcastInboxItem): Promise<void> => {
  if (expandedId.value === item.id) {
    expandedId.value = ""
    return
  }
  expandedId.value = item.id
  if (scope.value !== "received" || item.read_at !== null) return
  const message = await markRead(item.id)
  if (message) toast.error(message)
}

const markReadItem = async (item: BroadcastInboxItem): Promise<void> => {
  const message = await markRead(item.id)
  if (message) toast.error(message)
}

onMounted(() => {
  void load()
})
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 1040px;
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
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.blist {
  list-style: none;
  margin: 0;
  padding: 0;
}
.bitem {
  padding: 12px 0;
  border-bottom: 1px solid var(--line-soft);
  min-width: 0;
}
.bitem:last-child {
  border-bottom: 0;
}
.bhead {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  color: inherit;
  text-decoration: none;
}
.bhead:hover .btitle {
  color: var(--accent);
}
.btitle {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 14px;
  font-weight: var(--fw-medium);
  color: var(--ink);
}
.bhead.unread .btitle {
  font-weight: var(--fw-bold);
}
.btime {
  margin-left: auto;
  flex: none;
  font-size: 12px;
}
.bmeta {
  margin-top: 4px;
  font-size: 12px;
}
.bbody {
  margin-top: 12px;
  padding: 12px 16px;
  border: 1px solid var(--line-soft);
  border-radius: var(--r-ctl);
  background: var(--bg);
  min-width: 0;
}
.bact {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 12px;
}
.more {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding-top: 12px;
}
.bad {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
}
</style>
