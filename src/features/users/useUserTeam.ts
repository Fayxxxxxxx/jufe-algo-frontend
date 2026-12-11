/**
 * 资料页团队归属状态：GET /api/users/{id}/team。
 * 无队（team:null）是正常空态；404/500 都进 errorText，由卡片重试。
 */
import { ref } from "vue"
import { getUserTeam, type UserTeam } from "./api"
import { problemMessage } from "@/shared/api/problem"

export const useUserTeam = () => {
  const team = ref<UserTeam | null>(null)
  const loading = ref(false)
  const errorText = ref("")

  const load = async (userId: string | null | undefined): Promise<void> => {
    if (!userId) {
      team.value = null
      loading.value = false
      errorText.value = ""
      return
    }
    loading.value = true
    errorText.value = ""
    const result = await getUserTeam(userId)
    loading.value = false
    if (result.problem) {
      team.value = null
      errorText.value = problemMessage(result.problem)
      return
    }
    team.value = result.data?.team ?? null
  }

  return { team, loading, errorText, load }
}
