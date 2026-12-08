<template>
  <section class="page">
    <NoPermission v-if="forbidden" description="当前账号不是管理员，无法导入名单。" />

    <template v-else>
      <header class="page-h">
        <div>
          <h2>名单导入</h2>
          <p class="sub">上传 → 预览 diff → 确认提交；不自动移除名单里没出现的同学。</p>
        </div>
      </header>

      <RosterUploadCard @uploaded="onUploaded" @template-downloaded="onTemplateDownloaded" />

      <RosterDiffPanel
        :batch="current"
        :committing="committing"
        @commit="commitBatch"
        @discard="current = null"
      />

      <RosterBatchList
        :rows="rows as unknown as Record<string, unknown>[]"
        :query="query"
        :loading="loading"
        :error="errorText"
        :has-prev="hasPrev"
        :has-next="hasNext"
        :depth="depth"
        @update:query="applyQuery"
        @refresh="refresh"
        @view="viewBatch"
        @prev="goPrev"
        @next="goNext"
      />
    </template>
  </section>
</template>

<script setup lang="ts">
/**
 * 名单导入页（W2-18）：上传 → 预览 → 提交（CAS）。
 *
 * 提交是 PATCH 带 status=COMMITTED；409 表示已被别人提交或状态不符（CAS 冲突），
 * 按 problem.detail 提示并刷新，不假装成功。
 */
import { onMounted, ref } from "vue"
import {
  RosterBatchList,
  RosterDiffPanel,
  RosterUploadCard,
  useRosterBatches,
  type RosterImport,
} from "@/features/admin-roster"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import { toast } from "@/shared/utils/toast"

const {
  query,
  rows,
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
} = useRosterBatches()

const current = ref<RosterImport | null>(null)
const committing = ref(false)
const forbidden = ref(false)

const onUploaded = (batch: RosterImport): void => {
  current.value = batch
  toast.success("已生成预览，请确认后提交")
  void refresh()
}

const onTemplateDownloaded = (): void => {
  toast.success("模板已开始下载")
}

const viewBatch = async (batch: RosterImport): Promise<void> => {
  const result = await detail(batch.id)
  if (result.error) {
    if (result.error.includes("无权限")) forbidden.value = true
    toast.error(result.error)
    return
  }
  current.value = result.batch
}

const commitBatch = async (batch: RosterImport): Promise<void> => {
  if (committing.value) return
  committing.value = true
  const result = await commit(batch.id)
  committing.value = false
  if (result.error) {
    if (result.error.includes("无权限")) forbidden.value = true
    toast.error(result.error)
    void refresh()
    return
  }
  current.value = result.batch
  toast.success("名单已提交")
  void refresh()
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
.page-h h2 {
  margin: 0 0 4px;
  font-size: 18px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}
.sub {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
</style>
