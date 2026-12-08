/**
 * 名单批次列表状态（W2-18）：kind/status 过滤 + 游标分页 + 五态。
 */
import { computed, ref } from "vue"
import {
  commitRosterImport,
  getRosterImport,
  listRosterImports,
  type RosterImport,
  type RosterImportsPage,
  type RosterQuery,
} from "./api"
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
import { problemMessage } from "@/shared/api/problem"

/** 从页链接里取 cursor（trail 里存的是完整链接） */
const cursorOfLink = (link: string | undefined): string | undefined => {
  if (!link) return undefined
  const index = link.indexOf("cursor=")
  return index < 0 ? undefined : link.slice(index + "cursor=".length)
}

export const useRosterBatches = () => {
  const query = ref<RosterQuery>({ limit: 20 })
  const rows = ref<RosterImport[]>([])
  const page = ref<RosterImportsPage | null>(null)
  const trail = ref<CursorTrail>(trailReset())
  const loading = ref(false)
  const errorText = ref("")

  const hasNext = computed(() => hasNextPage(page.value))
  const hasPrev = computed(() => hasPrevPage(page.value))
  const depth = computed(() => trailDepth(trail.value))

  const load = async (cursor?: string): Promise<void> => {
    loading.value = true
    errorText.value = ""
    const result = await listRosterImports({ ...query.value, ...(cursor ? { cursor } : {}) })
    loading.value = false
    if (result.problem) {
      rows.value = []
      page.value = null
      errorText.value = problemMessage(result.problem)
      return
    }
    rows.value = (result.data?.items ?? []) as RosterImport[]
    page.value = result.data
  }

  const refresh = async (): Promise<void> => {
    const current = cursorOfLink(trail.value.current)
    await load(current)
  }

  const applyQuery = async (next: Partial<RosterQuery>): Promise<void> => {
    query.value = { ...query.value, ...next }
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
    const previous = trailBack(trail.value)
    trail.value = previous
    await load(cursorOfLink(previous.current))
  }

  /** 详情（提交后也用它刷新单条，保留 diff 快照） */
  const detail = async (id: string): Promise<{ batch: RosterImport | null; error: string }> => {
    const result = await getRosterImport(id)
    if (result.problem) return { batch: null, error: problemMessage(result.problem) }
    return { batch: result.data, error: "" }
  }

  /** 提交（CAS）：409 = 已被别人提交/状态不符，按 problem.detail 提示并刷新 */
  const commit = async (id: string): Promise<{ batch: RosterImport | null; error: string }> => {
    const result = await commitRosterImport(id)
    if (result.problem) return { batch: null, error: problemMessage(result.problem) }
    return { batch: result.data, error: "" }
  }

  return {
    query,
    rows,
    page,
    loading,
    errorText,
    hasNext,
    hasPrev,
    depth,
    refresh,
    applyQuery,
    goNext,
    goPrev,
    detail,
    commit,
  }
}
