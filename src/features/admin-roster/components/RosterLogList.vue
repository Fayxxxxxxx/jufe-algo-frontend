<template>
  <section class="card" data-testid="roster-log-list">
    <div class="card-h">
      <div class="card-t">导入日志</div>
      <div class="card-s">每次导入一条记录；解析失败也会留一条失败日志</div>
    </div>
    <div class="card-b">
      <div class="filters">
        <label class="fld">
          <span>名单类型</span>
          <select
            :value="query.kind ?? ''"
            data-testid="roster-kind-filter"
            @change="setKind(($event.target as HTMLSelectElement).value)"
          >
            <option value="">全部类型</option>
            <option value="ADMIN">行政班名单</option>
            <option value="ELECTIVE">选课班名单</option>
          </select>
        </label>
        <label class="fld">
          <span>状态</span>
          <select
            :value="query.status ?? ''"
            data-testid="roster-status-filter"
            @change="setStatus(($event.target as HTMLSelectElement).value)"
          >
            <option value="">全部状态</option>
            <option value="SUCCEEDED">成功</option>
            <option value="FAILED">失败</option>
          </select>
        </label>
        <div class="acts">
          <AppButton
            size="sm"
            :disabled="loading"
            data-testid="roster-refresh"
            @click="$emit('refresh')"
          >
            刷新
          </AppButton>
        </div>
      </div>

      <AppTable
        :columns="columns"
        :rows="rows"
        :loading="loading"
        :error="error"
        :row-key="(row) => String(row.id ?? '')"
        empty-title="还没有导入记录"
        empty-description="上传名单后，这里会显示每一次导入的结果"
        @retry="$emit('refresh')"
      >
        <template #cell-created_at="{ row }">
          {{ formatMonthDayTime(row.created_at) }}
        </template>
        <template #cell-kind="{ row }">
          {{ rosterKindText(row.kind) }}
        </template>
        <template #cell-file_name="{ row }">
          <LongText :text="String(row.file_name ?? '')" />
        </template>
        <template #cell-counts="{ row }">
          <span class="num-ish">{{ countsText(row) }}</span>
        </template>
        <template #cell-status="{ row }">
          <span class="st" :class="rosterStatusTone(row.status)" data-testid="roster-log-status">
            {{ rosterStatusText(row.status) }}
          </span>
        </template>
        <template #cell-error_message="{ row }">
          <LongText :text="String(row.error_message ?? '') || '—'" />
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
 * 导入日志表：时间/类型/文件/计数/状态/失败原因；kind + status 过滤；游标分页。
 * 失败原因可能很长（文件名+行号+学号），用 LongText 单行省略 + title。
 */
import AppButton from "@/shared/ui/AppButton.vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import CursorPager from "@/shared/ui/CursorPager.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import { rosterKindText, rosterStatusText, rosterStatusTone } from "@/shared/utils/adminLabels"
import type { RosterQuery } from "../api"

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
  prev: []
  next: []
}>()

const columns: TableColumn[] = [
  { key: "created_at", title: "时间", width: "120px" },
  { key: "kind", title: "类型", width: "120px" },
  { key: "file_name", title: "文件" },
  { key: "counts", title: "总 / 新增 / 更新 / 未变", align: "right" },
  { key: "status", title: "状态", width: "88px" },
  { key: "error_message", title: "失败原因" },
]

const countsText = (row: Record<string, unknown>): string =>
  "总 " +
  String(row.total_rows ?? 0) +
  " · 新增 " +
  String(row.inserted_rows ?? 0) +
  " · 更新 " +
  String(row.updated_rows ?? 0) +
  " · 未变 " +
  String(row.unchanged_rows ?? 0)

const setKind = (kind: string): void =>
  emit("update:query", { kind: (kind || undefined) as RosterQuery["kind"] })
const setStatus = (status: string): void =>
  emit("update:query", { status: (status || undefined) as RosterQuery["status"] })
</script>

<style scoped>
.card-b {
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
