/**
 * 首页公告取数（content 域）：最新 3 条，后端固定 is_pinned DESC, created_at DESC。
 * 置顶优先是后端排序口径，前端不再二次排序。
 */
import { listBulletins, type ApiResult, type BulletinListItem } from "@/features/content"

export const LATEST_BULLETIN_LIMIT = 3

export const fetchLatestBulletins = async (
  limit = LATEST_BULLETIN_LIMIT,
): Promise<ApiResult<BulletinListItem[]>> => {
  const result = await listBulletins({ limit })
  if (result.problem) return { data: null, problem: result.problem }
  // BulletinsPage = Page & { items?: ... }（交叉类型），先收窄再 slice，避免丢失具体元素类型
  const items: BulletinListItem[] = result.data?.items ?? []
  // 契约 limit 已生效；再截一次保证「最新 3 条」在 UI 侧也成立
  return { data: items.slice(0, limit), problem: null }
}
