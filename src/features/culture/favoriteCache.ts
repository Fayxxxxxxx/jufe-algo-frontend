/**
 * 我的收藏本机快照（P12 临时落点）。
 *
 * 契约缺口（2026-12-09 核实）：private.yaml 只提供 PUT/DELETE
 * /api/culture/articles/{id}/favorites，GET /api/culture/articles 没有 favorited 查询参数，
 * 后端也只有未接线的收藏 SQL（articles.sql「我的收藏」）。因此服务端目前无法列出「我收藏的文章」。
 *
 * 本模块只做**本机快照**：详情页收藏/取消时写入；/me/favorites 读取展示，并在页面明示
 * 「服务端列表接口待补，本页为本机记录」。契约补上后由 features/culture 的列表查询替换，
 * 不要让本缓存成为第二真相源。
 */
import type { CultureArticleDetail } from "./api"

/** 展示所需的最小快照（不存正文，避免把 Markdown 塞进 localStorage） */
export interface FavoriteSnapshot {
  id: string
  category: CultureArticleDetail["category"]
  title: string
  summary: string | null
  cover_asset_id: string | null
  author_name: string
  tags: string[]
  published_at: string | null
  /** 收藏时间（本机写入时间，ISO；仅用于排序展示） */
  favorited_at: string
}

const KEY_PREFIX = "jufe.favorites.v1."
const MAX_ITEMS = 100

const storageOf = (): Storage | null => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage
  } catch {
    return null
  }
}

const keyOf = (userId: string): string => KEY_PREFIX + userId

const read = (userId: string): FavoriteSnapshot[] => {
  const storage = storageOf()
  if (!storage || !userId) return []
  try {
    const raw = storage.getItem(keyOf(userId))
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (item): item is FavoriteSnapshot =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as { id?: unknown }).id === "string",
    )
  } catch {
    return []
  }
}

const write = (userId: string, items: FavoriteSnapshot[]): void => {
  const storage = storageOf()
  if (!storage || !userId) return
  try {
    storage.setItem(keyOf(userId), JSON.stringify(items.slice(0, MAX_ITEMS)))
  } catch {
    // 隐私模式/配额满：静默降级（页面仍可按空态提示），不阻断收藏动作
  }
}

/** 本机收藏列表（最近收藏在前；换设备/清缓存后为空 —— 页面必须说明） */
export const listFavorites = (userId: string): FavoriteSnapshot[] =>
  read(userId).sort((a, b) => b.favorited_at.localeCompare(a.favorited_at))

/** 写入/更新一条收藏快照（重复收藏按 id 覆盖） */
export const rememberFavorite = (userId: string, article: CultureArticleDetail): void => {
  if (!userId || !article?.id) return
  const snapshot: FavoriteSnapshot = {
    id: article.id,
    category: article.category,
    title: article.title,
    summary: article.summary,
    cover_asset_id: article.cover_asset_id,
    author_name: article.author_name,
    tags: article.tags ?? [],
    published_at: article.published_at,
    favorited_at: new Date().toISOString(),
  }
  write(userId, [snapshot, ...read(userId).filter((item) => item.id !== snapshot.id)])
}

/** 取消收藏：从本机快照移除 */
export const forgetFavorite = (userId: string, articleId: string): void => {
  if (!userId || !articleId) return
  write(
    userId,
    read(userId).filter((item) => item.id !== articleId),
  )
}
/** 本机存储是否可用（隐私模式/配额满时为 false，页面走错误态而不是假装「没有收藏」） */
export const favoritesStorageAvailable = (): boolean => {
  const storage = storageOf()
  if (!storage) return false
  try {
    const probe = KEY_PREFIX + "__probe__"
    storage.setItem(probe, "1")
    storage.removeItem(probe)
    return true
  } catch {
    return false
  }
}

/** 收藏快照 → 列表卡片可用的最小文章投影（仅展示字段，不含正文） */
export const favoriteToArticle = (item: FavoriteSnapshot) => ({
  id: item.id,
  category: item.category,
  status: "PUBLISHED" as const,
  title: item.title,
  summary: item.summary,
  cover_asset_id: item.cover_asset_id,
  author_id: "",
  author_name: item.author_name,
  pinned: false,
  published_at: item.published_at,
  reject_reason: null,
  view_count: 0,
  like_count: 0,
  favorite_count: 0,
  tags: item.tags,
  created_at: item.favorited_at,
  updated_at: item.favorited_at,
})
