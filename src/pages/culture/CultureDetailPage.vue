<template>
  <section class="page">
    <NoPermission v-if="forbidden" description="当前账号无权查看这篇文章。" />

    <LoadingState v-else-if="loading" title="正在读取文章" />

    <ErrorState v-else-if="errorText" title="文章加载失败" :message="errorText" @retry="load" />

    <div v-else-if="notFound" class="card" data-testid="detail-not-found">
      <EmptyState title="文章不存在或尚未发布" description="可能已被归档、删除，或作者还在等待审核">
        <AppButton size="sm" variant="primary" @click="goList">返回文化天地</AppButton>
      </EmptyState>
    </div>

    <template v-else-if="article">
      <header class="page-h">
        <div class="head-main">
          <div class="badges">
            <span class="st none">{{ categoryLabel }}</span>
            <span
              v-if="article.status !== 'PUBLISHED'"
              class="st"
              :class="statusTone"
              data-testid="detail-status"
            >
              {{ statusLabel }}
            </span>
            <span v-if="article.pinned" class="st wait" data-testid="detail-pinned">置顶</span>
          </div>
          <h1 class="h1" data-testid="detail-title">{{ article.title }}</h1>
          <p class="meta">
            <span data-testid="detail-author">{{ article.author_name }}</span>
            <span>·</span>
            <span class="num" data-testid="detail-time">{{ timeText }}</span>
            <span>·</span>
            <span class="num">阅读 {{ viewCount }}</span>
            <span>·</span>
            <span class="num" data-testid="detail-like-count">点赞 {{ likeCount }}</span>
          </p>
        </div>
        <div class="acts">
          <AppButton size="sm" @click="goList">返回列表</AppButton>
          <AppButton v-if="canEdit" size="sm" data-testid="detail-edit" @click="goEdit">
            编辑
          </AppButton>
        </div>
      </header>

      <div v-if="coverUrl" class="card cover-card">
        <img
          :src="coverUrl"
          :alt="article.title + ' 封面'"
          class="cover"
          data-testid="detail-cover"
        />
      </div>

      <div v-if="article.tags.length > 0" class="tags">
        <span v-for="tag in article.tags" :key="tag" class="tag">{{ tag }}</span>
      </div>

      <div
        v-if="article.status === 'REJECTED'"
        class="card reject-card"
        data-testid="detail-reject"
      >
        <div class="card-b reject-body">
          <p class="bad">这篇投稿被驳回：{{ article.reject_reason || "（审核未填写理由）" }}</p>
          <AppButton v-if="canEdit" size="sm" variant="primary" @click="goEdit">
            修改后重新提交
          </AppButton>
        </div>
      </div>

      <div class="card">
        <div class="card-h">
          <div class="card-t">正文</div>
          <div class="card-s">Markdown 经 marked + DOMPurify 清洗后渲染</div>
        </div>
        <div class="card-b">
          <MarkdownView :markdown="article.content_md" />
        </div>
      </div>

      <div class="card">
        <div class="card-b action-row">
          <AppButton
            size="sm"
            :variant="article.liked ? 'primary' : 'default'"
            :disabled="!isInteractive || mutating"
            :aria-pressed="article.liked"
            data-testid="detail-like"
            @click="onLike"
          >
            {{ article.liked ? "已点赞" : "点赞" }} {{ article.like_count }}
          </AppButton>
          <AppButton
            size="sm"
            :variant="article.favorited ? 'primary' : 'default'"
            :disabled="!isInteractive || mutating"
            :aria-pressed="article.favorited"
            data-testid="detail-favorite"
            @click="onFavorite"
          >
            {{ article.favorited ? "已收藏" : "收藏" }} {{ article.favorite_count }}
          </AppButton>

          <template v-if="canReview">
            <AppButton
              size="sm"
              variant="primary"
              :disabled="mutating"
              data-testid="detail-review-approve"
              @click="openReview('approve')"
            >
              通过
            </AppButton>
            <AppButton
              size="sm"
              variant="danger"
              :disabled="mutating"
              data-testid="detail-review-reject"
              @click="openReview('reject')"
            >
              驳回
            </AppButton>
          </template>

          <AppButton
            v-if="canPin"
            size="sm"
            :disabled="mutating"
            data-testid="detail-pin"
            @click="onPin"
          >
            {{ article.pinned ? "取消置顶" : "置顶" }}
          </AppButton>

          <AppButton
            v-if="canArchive"
            size="sm"
            variant="danger"
            :disabled="mutating"
            data-testid="detail-archive"
            @click="archiveOpen = true"
          >
            归档
          </AppButton>

          <span v-if="!isInteractive" class="muted">只有已发布文章可以点赞 / 收藏。</span>
        </div>
        <p v-if="actionError" class="bad action-error" data-testid="detail-action-error">
          {{ actionError }}
        </p>
        <p class="foot muted">
          封面/正文图片走登录态读取：GET /api/culture/assets/{id}（私有缓存 1
          天，禁止浏览器嗅探类型）。
        </p>
      </div>
    </template>

    <CultureReviewDialog
      :open="reviewOpen"
      :article-title="article?.title ?? ''"
      :mode="reviewMode"
      :submitting="reviewSubmitting"
      :server-error="reviewError"
      @close="reviewOpen = false"
      @submit="submitReview"
    />

    <AppModal
      :open="archiveOpen"
      title="归档文章"
      subtitle="归档后文章不再展示，荣誉墙上的关联会自动解除。"
      @close="archiveOpen = false"
    >
      <p>确认归档《{{ article?.title }}》？该操作不可撤销。</p>
      <p v-if="archiveError" class="bad" data-testid="detail-archive-error">{{ archiveError }}</p>
      <template #footer>
        <AppButton size="sm" :disabled="archiving" @click="archiveOpen = false">取消</AppButton>
        <AppButton
          size="sm"
          variant="danger"
          :disabled="archiving"
          data-testid="detail-archive-confirm"
          @click="confirmArchive"
        >
          {{ archiving ? "归档中…" : "确认归档" }}
        </AppButton>
      </template>
    </AppModal>
  </section>
</template>

<script setup lang="ts">
/**
 * 文化文章详情页（W5-09，/culture/:id）。
 *
 * - 正文只用 MarkdownView（marked + DOMPurify），页面不写 v-html；
 * - 点赞/收藏 PUT/DELETE 幂等，先乐观更新，失败回滚（composable 内处理）；
 * - staff 按字段级权限显示「审核 / 置顶 / 归档」；普通学生看不到这些入口；
 * - 非 PUBLISHED 且不可见 → 后端 404，页面走空态（不泄露文章是否存在）。
 */
import { computed, onMounted, ref } from "vue"
import { useRoute, useRouter } from "vue-router"
import { useAuthStore } from "@/shared/stores/auth"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import MarkdownView from "@/shared/ui/markdown/MarkdownView.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import { toast } from "@/shared/utils/toast"
import { formatCount } from "@/shared/utils/datetime"
import {
  CultureReviewDialog,
  cultureAssetUrl,
  cultureCategoryLabel,
  cultureStatusLabel,
  cultureStatusTone,
  formatCultureDateTime,
  useCultureArticle,
  forgetFavorite,
  rememberFavorite,
  type CultureReviewStatus,
} from "@/features/culture"

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const articleId = computed(() => String(route.params.id ?? ""))

const {
  article,
  loading,
  errorText,
  notFound,
  forbidden,
  mutating,
  actionError,
  canEdit,
  canReview,
  canPin,
  canArchive,
  isInteractive,
  load,
  toggleLike,
  toggleFavorite,
  review,
  togglePin,
  archive,
} = useCultureArticle(articleId)

const categoryLabel = computed(() => cultureCategoryLabel(article.value?.category))
const statusLabel = computed(() => cultureStatusLabel(article.value?.status))
const statusTone = computed(() => cultureStatusTone(article.value?.status))
const timeText = computed(() => formatCultureDateTime(article.value?.published_at))
const viewCount = computed(() => formatCount(article.value?.view_count))
const likeCount = computed(() => formatCount(article.value?.like_count))
const coverUrl = computed(() => cultureAssetUrl(article.value?.cover_asset_id))

const goList = (): void => {
  void router.push("/culture")
}

const goEdit = (): void => {
  if (!article.value) return
  void router.push("/culture/" + article.value.id + "/edit")
}

const onLike = async (): Promise<void> => {
  const ok = await toggleLike()
  if (!ok && actionError.value) toast.error(actionError.value)
}

/** 收藏成功/取消后顺手更新本机快照（列表页已改服务端 favorited=me，本快照只作离线兜底，见 favoriteCache.ts） */
const syncFavoriteCache = (): void => {
  const current = article.value
  const userId = auth.user?.id ?? ""
  if (!current || !userId) return
  if (current.favorited) rememberFavorite(userId, current)
  else forgetFavorite(userId, current.id)
}

const onFavorite = async (): Promise<void> => {
  const ok = await toggleFavorite()
  if (!ok) {
    if (actionError.value) toast.error(actionError.value)
    return
  }
  syncFavoriteCache()
}

const onPin = async (): Promise<void> => {
  const wasPinned = article.value?.pinned === true
  const ok = await togglePin()
  if (ok) toast.success(wasPinned ? "已取消置顶" : "已置顶")
  else if (actionError.value) toast.error(actionError.value)
}

/* ---- 审核对话框 ---- */
const reviewOpen = ref(false)
const reviewMode = ref<"approve" | "reject">("approve")
const reviewSubmitting = ref(false)
const reviewError = ref("")

const openReview = (mode: "approve" | "reject"): void => {
  reviewMode.value = mode
  reviewError.value = ""
  reviewOpen.value = true
}

const submitReview = async (payload: {
  status: CultureReviewStatus
  rejectReason: string
}): Promise<void> => {
  reviewSubmitting.value = true
  reviewError.value = ""
  const ok = await review(payload.status, payload.rejectReason)
  reviewSubmitting.value = false
  if (!ok) {
    reviewError.value = actionError.value || "审核失败，请重试"
    return
  }
  reviewOpen.value = false
  toast.success(payload.status === "PUBLISHED" ? "已通过并发布" : "已驳回")
}

/* ---- 归档确认 ---- */
const archiveOpen = ref(false)
const archiving = ref(false)
const archiveError = ref("")

const confirmArchive = async (): Promise<void> => {
  archiving.value = true
  archiveError.value = ""
  const ok = await archive()
  archiving.value = false
  if (!ok) {
    archiveError.value = actionError.value || "归档失败，请重试"
    return
  }
  archiveOpen.value = false
  toast.success("文章已归档")
}

onMounted(async () => {
  await load()
  // 详情返回 favorited=true 时顺手补一次本机快照（离线兜底；列表以服务端 favorited=me 为准）
  if (article.value?.favorited) syncFavoriteCache()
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

.head-main {
  min-width: 0;
  flex: 1;
}

.badges {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 8px;
}

.h1 {
  margin: 0 0 8px;
  font-size: 22px;
  line-height: 30px;
  font-weight: var(--fw-bold);
  color: var(--ink);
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

.acts {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.cover-card {
  overflow: hidden;
}

.cover {
  display: block;
  width: 100%;
  max-height: 360px;
  object-fit: cover;
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.tag {
  padding: 0 10px;
  line-height: 24px;
  border-radius: var(--r-pill);
  background: var(--card-2);
  color: var(--ink-2);
  font-size: 12px;
}

.reject-body {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding-top: 12px;
}

.reject-body .bad {
  margin: 0;
  font-size: 13px;
}

.action-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding-top: 12px;
}

.action-error {
  margin: 0;
  padding: 0 16px 12px;
  font-size: 12px;
}

.foot {
  margin: 0;
  padding: 0 16px 12px;
  font-size: 12px;
}

.bad {
  color: var(--bad);
  font-size: 12px;
}

.muted {
  color: var(--ink-3);
  font-size: 12px;
}
</style>
