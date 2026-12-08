<template>
  <section class="card">
    <div class="card-h">
      <div class="card-t">导入批次</div>
      <div class="card-s">最近上传的名单批次；点「查看」回到预览详情</div>
    </div>
    <div class="card-b">
      <div class="filters">
        <label class="fld">
          <span>类型</span>
          <select
            :value="query.kind ?? ''"
            @change="setKind(($event.target as HTMLSelectElement).value)"
          >
            <option value="">全部类型</option>
            <option value="ADMIN">行政班名单</option>
            <option value="ELECTIVE">选班班名单</option>
          </select>
        </label>
        <label class="fld">
          <span>状态</span>
          <select
            :value="query.status ?? ''"
            @change="setStatus(($event.target as HTMLSelectElement).value)"
          >
            <option value="">全部状态</option>
            <option value="PREVIEWED">待确认</option>
            <option value="COMMITTED">已导入</option>
            <option value="FAILED">失败</option>
          </select>
        </label>
        <div class="acts">
          <AppButton size="sm" :disabled="loading" @click="$emit('refresh')">刷新</AppButton>
        </div>
      </div>

      <AppTable
        :columns="columns"
        :rows="rows"
        :loading="loading"
        :error="error"
        :row-key="(row) => String(row.id ?? '')"
        empty-title="还没有导入过名单"
        empty-description="先在上面上传一个 xlsx/csv 文件"
        @retry="$emit('refresh')"
      >
        <template #cell-file="{ row }">
          <LongText :text="String(row.file_name ?? '')" />
        </template>
        <template #cell-kind="{ row }">
          {{ rosterKindText(row.kind) }}
        </template>
        <template #cell-status="{ row }">
          <span class="st" :class="rosterStatusTone(row.status)">{{
            rosterStatusText(row.status)
          }}</span>
        </template>
        <template #cell-diff="{ row }">
          <span class="num-ish"
            >+{{ row.added_rows ?? 0 }} / ~{{ row.updated_rows ?? 0 }} / ={{
              row.unchanged_rows ?? 0
            }}</span
          >
        </template>
        <template #cell-actions="{ row }">
          <AppButton
            size="sm"
            variant="ghost"
            data-testid="view-batch"
            @click="$emit('view', asBatch(row))"
          >
            查看
          </AppButton>
        </template>
      </AppTable>

      <CursorPager
        :has-prev="hasPrev"
        :has-next="hasNext"
        :depth="depth"
        :disabled="loading"
        @prev="$emit('prev')"
        @next="$emit('next')"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 批次列表（W2-18）：游标分页 + kind/status 过滤；状态用五态色点，不新造徽章样式。
 */
import AppButton from "@/shared/ui/AppButton.vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import CursorPager from "@/shared/ui/CursorPager.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import { rosterKindText, rosterStatusText, rosterStatusTone } from "@/shared/utils/adminLabels"
import type { RosterImport, RosterQuery } from "../api"

withDefaults(
  defineProps<{
    rows: Record<string, unknown>[]
    query: RosterQuery
    loading?: boolean
    error?: string
    hasPrev: boolean
    hasNext: boolean
    depth: number
  }>(),
  { loading: false, error: "" },
)

const emit = defineEmits<{
  "update:query": [query: RosterQuery]
  refresh: []
  view: [batch: RosterImport]
  prev: []
  next: []
}>()

const columns: TableColumn[] = [
  { key: "file", title: "文件" },
  { key: "kind", title: "类型" },
  { key: "status", title: "状态" },
  { key: "diff", title: "增/变/同", align: "right" },
  { key: "actions", title: "操作", align: "right" },
]

const setKind = (kind: string): void =>
  emit("update:query", { kind: (kind || undefined) as RosterQuery["kind"] })
const setStatus = (status: string): void =>
  emit("update:query", { status: (status || undefined) as RosterQuery["status"] })
const asBatch = (row: Record<string, unknown>): RosterImport => row as unknown as RosterImport
</script>

<style scoped>
.card {
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--card);
}
.card-h {
  padding: 14px 16px;
  border-bottom: 1px solid var(--line);
}
.card-t {
  font-size: 14px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}
.card-s {
  font-size: 12px;
  color: var(--ink-3);
}
.card-b {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.filters {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 12px;
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-2);
  min-width: 150px;
}
select {
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink);
  font-family: var(--font);
  font-size: 13px;
}
.acts {
  display: flex;
  gap: 8px;
}
.num-ish {
  font-variant-numeric: tabular-nums;
  font-size: 12px;
  color: var(--ink-2);
}
</style>
