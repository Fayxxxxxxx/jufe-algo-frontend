<template>
  <section class="page">
    <header class="page-h">
      <div>
        <h1 class="h1">我的收藏</h1>
        <p class="sub">收藏的文章集中在这里；点开卡片回到文化详情。</p>
      </div>
      <div class="acts">
        <AppButton size="sm" :disabled="loading" data-testid="favorites-refresh" @click="load">
          刷新
        </AppButton>
        <AppButton size="sm" @click="goCulture">去文化天地</AppButton>
      </div>
    </header>

    <p class="notice" data-testid="favorites-contract-note">
      说明：服务端尚未提供「我的收藏」列表接口（契约缺口，08 §2.13 / 附录 J P12）。
      本页展示**本机收藏记录**（在文化详情页点「收藏」时写入）；换设备或清除浏览器数据后不会出现。
      接口补齐后会自动切换为服务端游标列表。
    </p>

    <NoPermission v-if="forbidden" description="登录后才能查看自己的收藏。" />

    <ErrorState v-else-if="errorText" title="收藏列表不可用" :message="errorText" @retry="load" />

    <LoadingState v-else-if="loading" title="正在读取本机收藏" />

    <div v-else-if="favorites.length === 0" class="card" data-testid="favorites-empty">
      <EmptyState
        title="还没有收藏任何文章"
        description="在文化详情页点「收藏」，文章就会出现在这里"
        icon="inbox"
      >
        <AppButton
          size="sm"
          variant="primary"
          data-testid="favorites-empty-action"
          @click="goCulture"
        >
          去看看文化文章
        </AppButton>
      </EmptyState>
    </div>

    <div v-else class="grid" data-testid="favorites-list">
      <CultureArticleCard v-for="item in articles" :key="item.id" :article="item" />
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 我的收藏（P12）。
 *
 * 契约事实（2026-12-09）：private.yaml 只有收藏/取消收藏的 PUT/DELETE，
 * GET /api/culture/articles 没有 favorited 参数，后端也没有收藏列表 handler；
 * 因此本页无法从服务端读「我收藏了哪些文章」，只能展示详情页写入的本机快照
 * （features/culture/favoriteCache.ts）。这是**如实降级**，不是假数据：
 * 卡片内容来自文章详情接口，只是「收藏关系」存在本机。契约补上后替换为服务端游标列表。
 *
 * 五态：加载（hydrating 骨架）、错误（本机存储不可用）、无权限（无会话）、空（引导去文化）、
 * 长文本（CultureArticleCard 内部 title/省略）。
 */
import { computed, onMounted, ref } from "vue"
import { useRouter } from "vue-router"
import { useAuthStore } from "@/shared/stores/auth"
import {
  CultureArticleCard,
  favoriteToArticle,
  favoritesStorageAvailable,
  listFavorites,
  type CultureArticle,
} from "@/features/culture"
import AppButton from "@/shared/ui/AppButton.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"

const router = useRouter()
const auth = useAuthStore()

const favorites = ref<ReturnType<typeof listFavorites>>([])
const loading = ref(true)
const errorText = ref("")
const forbidden = ref(false)

const articles = computed<CultureArticle[]>(() =>
  favorites.value.map((item) => favoriteToArticle(item) as CultureArticle),
)

const load = (): void => {
  const userId = auth.user?.id ?? ""
  loading.value = true
  errorText.value = ""
  forbidden.value = false
  if (!userId) {
    loading.value = false
    forbidden.value = true
    return
  }
  if (!favoritesStorageAvailable()) {
    loading.value = false
    errorText.value = "浏览器存储不可用（可能是隐私模式或配额已满），无法读取本机收藏记录。"
    return
  }
  favorites.value = listFavorites(userId)
  loading.value = false
}

const goCulture = (): void => {
  void router.push("/culture")
}

onMounted(() => {
  load()
})
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 1200px;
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
  flex-wrap: wrap;
}
.notice {
  margin: 0;
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink-2);
  font-size: 12px;
  line-height: 18px;
  overflow-wrap: anywhere;
}
.grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
@media (max-width: 1024px) {
  .grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
