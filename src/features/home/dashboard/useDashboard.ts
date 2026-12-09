/**
 * 首页仪表盘五态：loading / error / empty / data。
 *
 * 空态口径：后端给的三个 AC 全是 0（或字段缺失）——新号还没有数据；
 * 只要有一个真实数字就进入数据态。0 是后端返回值，不是前端兜底。
 */
import { computed, ref } from "vue"
import { problemMessage } from "@/shared/api/problem"
import { fetchDashboardMetrics, type DashboardMetrics } from "./api"

const zeroOrMissing = (value: number | null): boolean => value === null || value === 0

export const useDashboard = (userId: () => string | null) => {
  const metrics = ref<DashboardMetrics | null>(null)
  // 首屏默认加载态，避免先闪一下空态
  const loading = ref(true)
  const errorText = ref("")

  const isEmpty = computed(() => {
    if (loading.value || errorText.value || !metrics.value) return false
    return (
      zeroOrMissing(metrics.value.todayAc) &&
      zeroOrMissing(metrics.value.weekAc) &&
      zeroOrMissing(metrics.value.careerAc) &&
      zeroOrMissing(metrics.value.weekSubmits)
    )
  })

  const load = async (): Promise<void> => {
    const id = userId()
    if (!id) {
      metrics.value = null
      loading.value = false
      errorText.value = "缺少用户标识"
      return
    }
    loading.value = true
    errorText.value = ""
    const result = await fetchDashboardMetrics(id)
    loading.value = false
    if (result.problem) {
      metrics.value = null
      errorText.value = problemMessage(result.problem)
      return
    }
    metrics.value = result.data
  }

  return { metrics, loading, errorText, isEmpty, load }
}
