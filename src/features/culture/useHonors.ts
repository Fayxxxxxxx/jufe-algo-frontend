/**
 * 荣誉墙列表（游标分页 / 加载更多 / 五态）。
 * CRUD 错误映射与表单状态由 HonorWallPage + HonorFormDialog 负责。
 */
import { computed, ref } from "vue"
import {
  fetchCultureHonors,
  type CultureHonor,
  type CultureHonorsPage,
  type CultureHonorsQuery,
} from "./api"
import { problemMessage } from "@/shared/api/problem"
import { hasNextPage, nextCursorOf } from "@/shared/utils/cursor"

const PAGE_SIZE = 20

export const useHonors = (limit = PAGE_SIZE) => {
  const pageSize = Math.min(100, Math.max(1, limit))
  const items = ref<CultureHonor[]>([])
  const page = ref<CultureHonorsPage | null>(null)
  // 首次挂载即会 load()：初始就是加载态
  const loading = ref(true)
  const loadingMore = ref(false)
  const errorText = ref("")
  const moreError = ref("")

  const hasMore = computed(() => hasNextPage(page.value))
  const isEmpty = computed(() => !loading.value && !errorText.value && items.value.length === 0)

  const queryOf = (cursor?: string): CultureHonorsQuery => {
    const query: CultureHonorsQuery = { limit: pageSize }
    if (cursor) query.cursor = cursor
    return query
  }

  const load = async (): Promise<void> => {
    loading.value = true
    errorText.value = ""
    moreError.value = ""
    const result = await fetchCultureHonors(queryOf())
    loading.value = false
    if (result.problem) {
      items.value = []
      page.value = null
      errorText.value = problemMessage(result.problem)
      return
    }
    items.value = (result.data?.items ?? []) as CultureHonor[]
    page.value = result.data
  }

  const loadMore = async (): Promise<void> => {
    if (loading.value || loadingMore.value || !hasMore.value) return
    const cursor = nextCursorOf(page.value)
    if (!cursor) return
    loadingMore.value = true
    moreError.value = ""
    const result = await fetchCultureHonors(queryOf(cursor))
    loadingMore.value = false
    if (result.problem) {
      moreError.value = problemMessage(result.problem)
      return
    }
    const nextItems = (result.data?.items ?? []) as CultureHonor[]
    const seen = new Set(items.value.map((item) => item.id))
    items.value = items.value.concat(nextItems.filter((item) => !seen.has(item.id)))
    page.value = result.data
  }

  const removeItem = (id: string): void => {
    items.value = items.value.filter((item) => item.id !== id)
  }

  return {
    items,
    page,
    loading,
    loadingMore,
    errorText,
    moreError,
    hasMore,
    isEmpty,
    load,
    refresh: load,
    loadMore,
    removeItem,
  }
}
