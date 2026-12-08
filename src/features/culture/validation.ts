/**
 * 文化域表单校验与错误文案映射（页面只消费这里的结果，不各写一套）。
 *
 * 前端校验只覆盖契约里可静态判断的约束（长度/必填/UUID 形状）；引用是否存在、
 * 状态机是否允许等交给后端，422/409 再映射到表单/操作提示。
 */
import { problemMessage, type Problem } from "@/shared/api/problem"
import {
  CULTURE_AWARD_LEVEL_MAX,
  CULTURE_CONTEST_NAME_MAX,
  CULTURE_HONOR_LINK_MAX,
  CULTURE_SUMMARY_MAX,
  CULTURE_TAGS_MAX,
  CULTURE_TITLE_MAX,
  CULTURE_TAG_MAX_RUNES,
} from "./constants"
import { isCultureUuid } from "./format"
import type { CultureArticleCategory } from "./api"

export interface CultureArticleForm {
  category: CultureArticleCategory
  title: string
  summary: string
  content: string
  tags: string[]
  coverAssetId: string | null
}

export const emptyCultureArticleForm = (
  category: CultureArticleCategory = "NEWS",
): CultureArticleForm => ({
  category,
  title: "",
  summary: "",
  content: "",
  tags: [],
  coverAssetId: null,
})

export interface CultureArticleFormErrors {
  title?: string
  summary?: string
  content?: string
  tags?: string
}

/** 投稿/编辑表单校验（只返回错误，不抛异常） */
export const validateCultureArticleForm = (
  form: Pick<CultureArticleForm, "title" | "summary" | "content" | "tags">,
): CultureArticleFormErrors => {
  const errors: CultureArticleFormErrors = {}
  const title = form.title.trim()
  if (!title) errors.title = "请输入标题"
  else if (title.length > CULTURE_TITLE_MAX) errors.title = `标题不能超过 ${CULTURE_TITLE_MAX} 字`

  const summary = form.summary.trim()
  if (summary.length > CULTURE_SUMMARY_MAX) {
    errors.summary = `摘要不能超过 ${CULTURE_SUMMARY_MAX} 字`
  }

  if (!form.content.trim()) errors.content = "正文不能为空"

  if (form.tags.length > CULTURE_TAGS_MAX) {
    errors.tags = `标签最多 ${CULTURE_TAGS_MAX} 个`
  } else if (form.tags.some((tag) => tag.trim().length > CULTURE_TAG_MAX_RUNES)) {
    errors.tags = `单个标签不能超过 ${CULTURE_TAG_MAX_RUNES} 字`
  }
  return errors
}

/** 标签归一：去空白、去空项、去重（顺序保持） */
export const normalizeCultureTags = (tags: string[]): string[] => {
  const seen = new Set<string>()
  const result: string[] = []
  for (const raw of tags) {
    const tag = String(raw ?? "").trim()
    if (!tag || seen.has(tag)) continue
    seen.add(tag)
    result.push(tag)
  }
  return result
}

/* ---------------- 图片上传错误 → 中文 ---------------- */

/** 上传 413/415/422 的固定映射（后端 detail 优先，避免只显示「操作失败」） */
export const cultureUploadErrorText = (problem: Problem): string => {
  const detail = problem.detail?.trim()
  if (problem.status === 413 || problem.code === "PAYLOAD_TOO_LARGE") {
    return detail || "图片超过 2MB，上传被拒绝；请压缩后再试。"
  }
  if (problem.status === 415 || problem.code === "UNSUPPORTED_MEDIA_TYPE") {
    return detail || "图片格式不支持：仅接受 JPG / PNG / WebP。"
  }
  if (problem.status === 422 || problem.code === "UNPROCESSABLE") {
    return detail || "图片内容无法识别，请换一张图片重试。"
  }
  return problemMessage(problem)
}

/* ---------------- 荣誉墙表单 ---------------- */

export interface CultureHonorFormValues {
  contestName: string
  awardLevel: string
  awardedOn: string
  memberUserIds: string[]
  certificateAssetId: string | null
  articleId: string
  link: string
}

export const emptyCultureHonorForm = (): CultureHonorFormValues => ({
  contestName: "",
  awardLevel: "",
  awardedOn: "",
  memberUserIds: [],
  certificateAssetId: null,
  articleId: "",
  link: "",
})

export interface CultureHonorFormErrors {
  contestName?: string
  awardLevel?: string
  awardedOn?: string
  articleId?: string
  link?: string
}

/** 荣誉表单校验（article_id 只校验 UUID 形状；存在性由后端 422 判定） */
export const validateCultureHonorForm = (form: CultureHonorFormValues): CultureHonorFormErrors => {
  const errors: CultureHonorFormErrors = {}
  const contestName = form.contestName.trim()
  if (!contestName) errors.contestName = "请输入比赛/赛事名称"
  else if (contestName.length > CULTURE_CONTEST_NAME_MAX) {
    errors.contestName = `比赛名称不能超过 ${CULTURE_CONTEST_NAME_MAX} 字`
  }

  if (form.awardLevel.trim().length > CULTURE_AWARD_LEVEL_MAX) {
    errors.awardLevel = `奖项级别不能超过 ${CULTURE_AWARD_LEVEL_MAX} 字`
  }

  if (form.awardedOn.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(form.awardedOn.trim())) {
    errors.awardedOn = "获奖日期格式应为 YYYY-MM-DD"
  }

  const articleId = form.articleId.trim()
  if (articleId && !isCultureUuid(articleId)) {
    errors.articleId = "关联长文 ID 应为文章详情地址里的 UUID"
  }

  const link = form.link.trim()
  if (link.length > CULTURE_HONOR_LINK_MAX) {
    errors.link = `外链不能超过 ${CULTURE_HONOR_LINK_MAX} 字`
  } else if (link && !/^https?:\/\//i.test(link)) {
    errors.link = "外链需以 http:// 或 https:// 开头"
  }
  return errors
}

/** 荣誉写操作错误 → 中文（422 优先透出后端 detail，便于定位是成员/证书/长文哪个引用无效） */
export const cultureHonorErrorText = (problem: Problem): string => {
  const detail = problem.detail?.trim()
  if (problem.status === 422 || problem.code === "UNPROCESSABLE") {
    return detail || "引用的成员、证书图片或荣誉长文不存在，请检查后重试。"
  }
  if (problem.status === 403 || problem.code === "PERMISSION_DENIED") {
    return detail || "只有管理员与教师可以维护荣誉墙。"
  }
  return problemMessage(problem)
}
