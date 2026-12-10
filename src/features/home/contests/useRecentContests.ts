/** 首页「平台最近比赛」五态：loading / error / empty / data。 */
import { computed, ref } from "vue"
import { problemMessage } from "@/shared/api/problem"
import type { CalendarEntry } from "@/features/contest"
import { fetchRecentContests, RECENT_CONTEST_LIMIT } from "./api"

export const useRecentContests = (limit = RECENT_CONTEST_LIMIT) => {
  const items = ref<CalendarEntry[]>([])
  const loading = ref(true)
  const errorText = ref("")

  const isEmpty = computed(() => !loading.value && !errorText.value && items.value.length === 0)

  const load = async (): Promise<void> => {
    loading.value = true
    errorText.value = ""
    const result = await fetchRecentContests(limit)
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
