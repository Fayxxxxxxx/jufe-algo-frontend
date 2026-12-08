/**
 * 排行榜状态（W3e-04）：cursor 翻页 + 五态 + 非法游标恢复。
 *
 * 关键点（Lead 要求）：**只用 cursor 翻页**（绝不 offset）；后端对坏游标返回 400 时
 * 不静默失败——清掉游标栈、给人话提示，并保留「重试」入口（重试 = 回到第一页重新取）。
 */
import { computed, ref } from "vue"
import {
  fetchRankings,
  type RankingsPage,
  type RankingRow,
  type RankingScope,
  type RankingPeriod,
} from "./api"
import { isInvalidCursorProblem } from "./constants"
import { problemMessage } from "@/shared/api/problem"
import {
  hasNextPage,
  hasPrevPage,
  nextCursorOf,
  trailBack,
  trailDepth,
  trailForward,
  trailReset,
  type CursorTrail,
} from "@/shared/utils/cursor"

const cursorOfLink = (link: string | undefined): string | undefined => {
  if (!link) return undefined
  const index = link.indexOf("cursor=")
  return index < 0 ? undefined : link.slice(index + "cursor=".length)
}

export const useRankings = () => {
  const scope = ref<RankingScope>("GLOBAL")
  const scopeId = ref<string>("")
  const period = ref<RankingPeriod>("CAREER")

  const rows = ref<RankingRow[]>([])
  const page = ref<RankingsPage | null>(null)
  const trail = ref<CursorTrail>(trailReset())
  const loading = ref(false)
  const errorText = ref("")
  /** 游标失效提示（与普通错误分开，便于页面给「重试」按钮） */
  const cursorError = ref(false)

  const hasNext = computed(() => hasNextPage(page.value))
  const hasPrev = computed(() => hasPrevPage(page.value))
  const depth = computed(() => trailDepth(trail.value))

  const baseQuery = () => ({
    scope: scope.value,
    period: period.value,
    limit: 20,
    ...(scope.value === "GLOBAL" ? {} : scopeId.value ? { scope_id: scopeId.value } : {}),
  })

  const load = async (cursor?: string): Promise<void> => {
    loading.value = true
    errorText.value = ""
    cursorError.value = false
    const result = await fetchRankings({ ...baseQuery(), ...(cursor ? { cursor } : {}) })
    loading.value = false
    if (result.problem) {
      rows.value = []
      page.value = null
      errorText.value = problemMessage(result.problem)
      // 只有「带着游标翻页」时的 400 才算游标失效；
      // 400 INVALID_ARGUMENT 也可能是 scope/scope_id 组合非法（那是参数错误，不是游标问题）。
      if (cursor && isInvalidCursorProblem(result.problem)) {
        cursorError.value = true
        trail.value = trailReset()
        errorText.value = "翻页游标已失效（榜单可能已刷新），已回到第一页，请重试。"
      }
      return
    }
    rows.value = result.data?.items ?? []
    page.value = result.data
  }

  const refresh = async (): Promise<void> => load(cursorOfLink(trail.value.current))

  /** 换 scope/period：回到第一页 */
  const applyFilters = async (next: {
    scope?: RankingScope
    scopeId?: string
    period?: RankingPeriod
  }): Promise<void> => {
    if (next.scope) scope.value = next.scope
    if (next.scopeId !== undefined) scopeId.value = next.scopeId
    if (next.period) period.value = next.period
    trail.value = trailReset()
    await load()
  }

  const goNext = async (): Promise<void> => {
    const cursor = nextCursorOf(page.value)
    if (!cursor || !page.value?.next) return
    trail.value = trailForward(trail.value, page.value.next)
    await load(cursor)
  }

  const goPrev = async (): Promise<void> => {
    trail.value = trailBack(trail.value)
    await load(cursorOfLink(trail.value.current))
  }

  /** 非法游标后的恢复：回第一页 */
  const recover = async (): Promise<void> => {
    trail.value = trailReset()
    cursorError.value = false
    await load()
  }

  return {
    scope,
    scopeId,
    period,
    rows,
    page,
    loading,
    errorText,
    cursorError,
    hasNext,
    hasPrev,
    depth,
    load,
    refresh,
    applyFilters,
    goNext,
    goPrev,
    recover,
  }
}
