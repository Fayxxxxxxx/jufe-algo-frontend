/**
 * 文化文章列表（游标分页 / 加载更多 / 五态）。
 *
 * 契约：排序由服务端固定 pinned DESC, published_at DESC；next 为 null 即末页。
 * 本 composable 只把 next 链接里的 cursor 原样回传（shared/utils/cursor），不猜 total。
 */
import { computed, ref } from "vue"
import {
  fetchCultureArticles,
  type CultureArticle,
  type CultureArticleCategory,
  type CultureArticleListStatus,
  type CultureArticlesPage,
  type CultureArticlesQuery,
} from "./api"
import { problemMessage } from "@/shared/api/problem"
import { hasNextPage, nextCursorOf } from "@/shared/utils/cursor"

export interface UseCultureArticlesOptions {
  category?: CultureArticleCategory | ""
  status?: CultureArticleListStatus | ""
  limit?: number
}

const PAGE_SIZE = 20

export const useCultureArticles = (options: UseCultureArticlesOptions = {}) => {
  const category = ref<CultureArticleCategory | "">(options.category ?? "")
  const status = ref<CultureArticleListStatus | "">(options.status ?? "")
  const limit = Math.min(100, Math.max(1, options.limit ?? PAGE_SIZE))

  const items = ref<CultureArticle[]>([])
  const page = ref<CultureArticlesPage | null>(null)
  // 首次挂载即会 load()：初始就是加载态，避免先闪空态再切加载态
  const loading = ref(true)
  const loadingMore = ref(false)
  const errorText = ref("")
  const moreError = ref("")
  const forbidden = ref(false)

  const hasMore = computed(() => hasNextPage(page.value))
  const isEmpty = computed(
    () => !loading.value && !errorText.value && !forbidden.value && items.value.length === 0,
  )

  const queryOf = (cursor?: string): CultureArticlesQuery => {
    const query: CultureArticlesQuery = { limit }
    if (category.value) query.category = category.value
    if (status.value) query.status = status.value
    if (cursor) query.cursor = cursor
    return query
  }

  const load = async (): Promise<void> => {
    loading.value = true
    errorText.value = ""
    moreError.value = ""
    forbidden.value = false
    const result = await fetchCultureArticles(queryOf())
    loading.value = false
    if (result.problem) {
      items.value = []
      page.value = null
      if (result.problem.status === 403) {
        forbidden.value = true
        errorText.value = problemMessage(result.problem)
        return
      }
      errorText.value = problemMessage(result.problem)
      return
    }
    items.value = (result.data?.items ?? []) as CultureArticle[]
    page.value = result.data
  }

  const loadMore = async (): Promise<void> => {
    if (loading.value || loadingMore.value || !hasMore.value) return
    const cursor = nextCursorOf(page.value)
    if (!cursor) return
    loadingMore.value = true
    moreError.value = ""
    const result = await fetchCultureArticles(queryOf(cursor))
    loadingMore.value = false
    if (result.problem) {
      // 已加载的内容保留，只在底部提示「加载更多失败」
      moreError.value = problemMessage(result.problem)
      return
    }
    const nextItems = (result.data?.items ?? []) as CultureArticle[]
    const seen = new Set(items.value.map((item) => item.id))
    items.value = items.value.concat(nextItems.filter((item) => !seen.has(item.id)))
    page.value = result.data
  }

  const applyCategory = async (next: CultureArticleCategory | ""): Promise<void> => {
    if (category.value === next) return
    category.value = next
    await load()
  }

  const removeItem = (id: string): void => {
    items.value = items.value.filter((item) => item.id !== id)
  }

  return {
    category,
    status,
    items,
    page,
    loading,
    loadingMore,
    errorText,
    moreError,
    forbidden,
    hasMore,
    isEmpty,
    load,
    refresh: load,
    loadMore,
    applyCategory,
    removeItem,
  }
}
