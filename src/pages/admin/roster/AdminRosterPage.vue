<template>
  <section class="page">
    <NoPermission v-if="forbidden" description="当前账号不是管理员，无法导入名单。" />

    <template v-else>
      <PageHeader :crumbs="crumbs" />

      <RosterUploadCard
        @imported="onImported"
        @failed="onFailed"
        @forbidden="forbidden = true"
        @template-downloaded="onTemplateDownloaded"
      />

      <RosterImportResult v-if="lastImport" :item="lastImport" @dismiss="lastImport = null" />

      <RosterLogList
        :rows="rows as unknown as Record<string, unknown>[]"
        :query="query"
        :loading="loading"
        :error="errorText"
        :has-prev="hasPrev"
        :has-next="hasNext"
        :depth="depth"
        @update:query="applyQuery"
        @refresh="refresh"
        @prev="goPrev"
        @next="goNext"
      />
    </template>
  </section>
</template>

<script setup lang="ts">
/**
 * 名单导入页：上传即导入 + 本次导入计数 + 导入日志。
 *
 * URL 的 ?status=FAILED（后台首页入口）作为初始状态筛选；kind/status 切换只在本页生效，
 * 不要求同步回 URL。403 PERMISSION_DENIED 整页无权限；上传失败保留文件并刷新日志（后端会留 FAILED 行）。
 */
import { onMounted, ref } from "vue"
import { useRoute } from "vue-router"
import {
  RosterImportResult,
  RosterLogList,
  RosterUploadCard,
  useRosterImports,
  type RosterImport,
  type RosterQuery,
} from "@/features/admin-roster"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import { toast } from "@/shared/utils/toast"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = [{ label: "后台", to: "/dashboard" }, { label: "名单导入" }]

const route = useRoute()

/** ?status= 只认 FAILED/SUCCEEDED，其它值忽略 */
const statusFromQuery = (value: unknown): RosterQuery["status"] => {
  const raw = Array.isArray(value) ? value[0] : value
  return raw === "FAILED" || raw === "SUCCEEDED" ? raw : undefined
}

const initialStatus = statusFromQuery(route.query.status)
const {
  query,
  rows,
  loading,
  errorText,
  forbidden,
  hasNext,
  hasPrev,
  depth,
  refresh,
  applyQuery,
  goNext,
  goPrev,
} = useRosterImports(initialStatus ? { status: initialStatus } : undefined)

const lastImport = ref<RosterImport | null>(null)

const importMessage = (item: RosterImport): string => {
  if (item.inserted_rows === 0 && item.updated_rows === 0) {
    return "名单没有变化（未变 " + item.unchanged_rows + " 行）"
  }
  return (
    "导入完成：总 " +
    item.total_rows +
    " 行，新增 " +
    item.inserted_rows +
    "，更新 " +
    item.updated_rows +
    "，未变 " +
    item.unchanged_rows
  )
}

const onImported = (item: RosterImport): void => {
  lastImport.value = item
  toast.success(importMessage(item))
  // 回到第 1 页看最新日志；保留当前 kind/status 过滤
  void applyQuery({})
}

const onFailed = (): void => {
  // 解析失败时后端已写一条 FAILED 日志，刷新列表让管理员看到
  void refresh()
}

const onTemplateDownloaded = (): void => {
  toast.success("模板已开始下载")
}

onMounted(() => {
  void refresh()
})
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
</style>
