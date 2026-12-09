/** 首页「我的提交」五态：loading / error / empty / data。 */
import { computed, ref } from "vue"
import { problemMessage } from "@/shared/api/problem"
import type { Submission, SubmissionAvailability } from "@/features/stats"
import { fetchRecentSubmissions, RECENT_SUBMISSION_LIMIT } from "./api"

export const useRecentSubmissions = (limit = RECENT_SUBMISSION_LIMIT) => {
  const items = ref<Submission[]>([])
  const availability = ref<SubmissionAvailability | null>(null)
  const loading = ref(true)
  const errorText = ref("")

  const isEmpty = computed(() => !loading.value && !errorText.value && items.value.length === 0)

  const load = async (): Promise<void> => {
    loading.value = true
    errorText.value = ""
    const result = await fetchRecentSubmissions(limit)
    loading.value = false
    if (result.problem) {
      items.value = []
      availability.value = null
      errorText.value = problemMessage(result.problem)
      return
    }
    items.value = result.data?.items ?? []
    availability.value = result.data?.availability ?? null
  }

  return { items, availability, loading, errorText, isEmpty, load }
}
