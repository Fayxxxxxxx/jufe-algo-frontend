/** 首页公告五态：loading / error / empty / data。 */
import { computed, ref } from "vue"
import { problemMessage } from "@/shared/api/problem"
import type { BulletinListItem } from "@/features/content"
import { fetchLatestBulletins, LATEST_BULLETIN_LIMIT } from "./api"

export const useAnnouncements = (limit = LATEST_BULLETIN_LIMIT) => {
  const items = ref<BulletinListItem[]>([])
  const loading = ref(true)
  const errorText = ref("")

  const isEmpty = computed(() => !loading.value && !errorText.value && items.value.length === 0)

  const load = async (): Promise<void> => {
    loading.value = true
    errorText.value = ""
    const result = await fetchLatestBulletins(limit)
    loading.value = false
    if (result.problem) {
      items.value = []
      errorText.value = problemMessage(result.problem)
      return
    }
    items.value = result.data ?? []
  }

  return { items, loading, errorText, isEmpty, load }
}
