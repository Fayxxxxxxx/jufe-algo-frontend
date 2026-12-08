<template>
  <section class="page">
    <header class="page-h">
      <div>
        <h1 class="h1">文化审核台</h1>
        <p class="sub">待审核投稿：通过后立即发布；驳回必须填写理由（作者可见）。</p>
      </div>
      <div class="acts">
        <AppButton size="sm" :disabled="loading" @click="refresh">刷新</AppButton>
        <AppButton size="sm" @click="goList">文化天地</AppButton>
      </div>
    </header>

    <p v-if="notice" class="notice" data-testid="review-notice">{{ notice }}</p>

    <NoPermission v-if="forbidden" description="只有助教 / 教师 / 管理员可以审核投稿。" />
    <LoadingState v-else-if="loading" title="正在读取待审投稿" />
    <ErrorState
      v-else-if="errorText"
      title="待审列表加载失败"
      :message="errorText"
      @retry="refresh"
    />
    <div v-else-if="items.length === 0" class="card" data-testid="review-empty">
      <EmptyState title="暂无待审核投稿" description="学生提交后，这里会出现待审文章">
        <AppButton size="sm" @click="refresh">刷新</AppButton>
      </EmptyState>
    </div>

    <template v-else>
      <div class="card">
        <div class="card-h">
          <div class="card-t">待审核</div>
          <div class="card-s">共 {{ items.length }} 篇（游标分页，不显示总数）</div>
        </div>
        <div class="list" data-testid="review-list">
          <article v-for="item in items" :key="item.id" class="review-row" data-testid="review-row">
            <div class="main">
              <div class="tops">
                <span class="st none">{{ cultureCategoryLabel(item.category) }}</span>
                <span class="st wait">待审核</span>
              </div>
              <h3 class="title">
                <RouterLink class="title-link" :to="cultureArticlePath(item.id)">
                  {{ item.title }}
                </RouterLink>
              </h3>
              <p class="summary">{{ cultureArticleSummary(item.summary) }}</p>
              <p class="meta">
                <span class="author" :title="item.author_name">{{ item.author_name }}</span>
                <span>·</span>
                <span class="num">{{ updatedText(item) }}</span>
                <template v-if="item.tags.length > 0">
                  <span>·</span>
                  <span class="tags-text">{{ item.tags.join(" / ") }}</span>
                </template>
              </p>
            </div>
            <div class="row-acts">
              <AppButton
                size="sm"
                variant="primary"
                :disabled="submittingId === item.id"
                :data-testid="'review-approve-' + item.id"
                @click="openReview(item, 'approve')"
              >
                通过
              </AppButton>
              <AppButton
                size="sm"
                variant="danger"
                :disabled="submittingId === item.id"
                :data-testid="'review-reject-' + item.id"
                @click="openReview(item, 'reject')"
              >
                驳回
              </AppButton>
            </div>
          </article>
        </div>
      </div>

      <p v-if="moreError" class="bad" data-testid="review-more-error">{{ moreError }}</p>
      <div class="more">
        <AppButton
          v-if="hasMore"
          size="sm"
          :disabled="loadingMore"
          data-testid="review-load-more"
          @click="loadMore"
        >
          {{ loadingMore ? "加载中…" : "加载更多" }}
        </AppButton>
        <span v-else class="muted">已经到底了</span>
      </div>
    </template>

    <CultureReviewDialog
      :open="dialogOpen"
      :article-title="active?.title ?? ''"
      :mode="mode"
      :submitting="submitting"
      :server-error="dialogError"
      @close="closeDialog"
      @submit="submitReview"
    />
  </section>
</template>

<script setup lang="ts">
/**
 * 文化审核台（W5-09，/culture/review，requiresRole=staff）。
 *
 * - 只查 status=PENDING（学生传非 PUBLISHED 会 403，故本页仅 staff 可达）；
 * - 通过 → PATCH {status: PUBLISHED}；驳回 → PATCH {status: REJECTED, reject_reason}；
 * - 操作成功后把条目从队列移除并给一条可见提示；403 走 NoPermission 五态。
 */
import { computed, onMounted, ref } from "vue"
import { useRouter } from "vue-router"
import { RouterLink } from "vue-router"
import { problemMessage } from "@/shared/api/problem"
import { toast } from "@/shared/utils/toast"
import AppButton from "@/shared/ui/AppButton.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import {
  CultureReviewDialog,
  cultureArticlePath,
  cultureArticleSummary,
  cultureCategoryLabel,
  formatCultureDateTime,
  updateCultureArticle,
  useCultureArticles,
  type CultureArticle,
  type CultureReviewStatus,
} from "@/features/culture"

const router = useRouter()

const {
  items,
  loading,
  loadingMore,
  errorText,
  moreError,
  forbidden,
  hasMore,
  refresh,
  loadMore,
  removeItem,
} = useCultureArticles({ status: "PENDING" })

const dialogOpen = ref(false)
const mode = ref<"approve" | "reject">("approve")
const active = ref<CultureArticle | null>(null)
const submitting = ref(false)
const submittingId = ref("")
const dialogError = ref("")
const notice = ref("")

const updatedText = (item: CultureArticle): string => formatCultureDateTime(item.updated_at)

const openReview = (item: CultureArticle, nextMode: "approve" | "reject"): void => {
  active.value = item
  mode.value = nextMode
  dialogError.value = ""
  dialogOpen.value = true
}

const closeDialog = (): void => {
  if (submitting.value) return
  dialogOpen.value = false
}

const submitReview = async (payload: {
  status: CultureReviewStatus
  rejectReason: string
}): Promise<void> => {
  const current = active.value
  if (!current || submitting.value) return
  submitting.value = true
  submittingId.value = current.id
  dialogError.value = ""
  const body =
    payload.status === "REJECTED"
      ? { status: payload.status, reject_reason: payload.rejectReason.trim() }
      : { status: payload.status }
  const result = await updateCultureArticle(current.id, body)
  submitting.value = false
  submittingId.value = ""
  if (result.problem) {
    dialogError.value = problemMessage(result.problem)
    return
  }
  removeItem(current.id)
  dialogOpen.value = false
  notice.value =
    payload.status === "PUBLISHED"
      ? "已通过《" + current.title + "》并发布"
      : "已驳回《" + current.title + "》"
  toast.success(notice.value)
}

const goList = (): void => {
  void router.push("/culture")
}

onMounted(() => {
  void refresh()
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

.notice {
  margin: 0;
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ok);
  font-size: 12px;
}

.list {
  display: flex;
  flex-direction: column;
}

.review-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 16px;
  border-top: 1px solid var(--line-soft);
  min-width: 0;
}

.review-row:first-child {
  border-top: 0;
}

.main {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  flex: 1;
}

.tops {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.title {
  margin: 0;
  font-size: 14px;
  line-height: 20px;
  font-weight: var(--fw-bold);
  min-width: 0;
}

.title-link {
  color: var(--ink);
  text-decoration: none;
  overflow-wrap: anywhere;
}

.title-link:hover {
  color: var(--accent);
}

.summary {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--ink-3);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
}

.meta {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 12px;
  color: var(--ink-3);
}

.author {
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--ink-2);
}

.tags-text {
  color: var(--ink-2);
  overflow-wrap: anywhere;
}

.row-acts {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
}

.more {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 40px;
}

.bad {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
}

.muted {
  color: var(--ink-3);
  font-size: 12px;
}

@media (max-width: 640px) {
  .review-row {
    flex-direction: column;
    gap: 8px;
  }

  .row-acts {
    align-self: flex-end;
  }
}
</style>
