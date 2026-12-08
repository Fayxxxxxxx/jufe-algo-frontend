<template>
  <AppTable
    :columns="columns"
    :rows="rows"
    :loading="loading"
    :error="errorText"
    :row-key="(row) => String(row.user_id ?? '')"
    empty-title="榜单暂无数据"
    empty-description="榜单每小时刷新；刚绑定的账号要等下一次同步后才有分数"
    @retry="$emit('retry')"
  >
    <template #cell-rank="{ row }">
      <span class="rank">{{ nullableCountText(Number(row.rank)) }}</span>
    </template>
    <template #cell-name="{ row }">
      <LongText :text="String(row.name ?? '') || String(row.username ?? '')" />
    </template>
    <template #cell-class="{ row }">
      <LongText :text="String(row.class_name ?? '') || '—'" />
    </template>
    <template #cell-team="{ row }">
      <LongText :text="String(row.team_name ?? '') || '—'" />
    </template>
    <template #cell-score="{ row }">
      <span class="num">{{ nullableCountText(Number(row.score)) }}</span>
    </template>
    <template #cell-week="{ row }">
      <!-- 周增量缺失时显示「—」而不是 0（契约：null 表示没有这项数据） -->
      <span class="num">{{ nullableCountText(row.week_score as number | null | undefined) }}</span>
    </template>
    <template #cell-last="{ row }">
      <span class="muted">{{ formatMonthDayTime(row.last_submit_at) }}</span>
    </template>
  </AppTable>
</template>

<script setup lang="ts">
/** 排行榜表格（W3e-04）：数值列 tabular-nums；null 一律「—」，不 fallback 成 0 */
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import { nullableCountText } from "@/shared/utils/nullable"

withDefaults(
  defineProps<{
    rows: Record<string, unknown>[]
    loading?: boolean
    errorText?: string
  }>(),
  { loading: false, errorText: "" },
)

defineEmits<{ retry: [] }>()

const columns: TableColumn[] = [
  { key: "rank", title: "名次", align: "right" },
  { key: "name", title: "姓名" },
  { key: "class", title: "班级" },
  { key: "team", title: "团队" },
  { key: "score", title: "总分", align: "right" },
  { key: "week", title: "本周", align: "right" },
  { key: "last", title: "最近提交" },
]
</script>

<style scoped>
.rank {
  font-variant-numeric: tabular-nums;
  font-weight: var(--fw-num);
  color: var(--ink);
}
.num {
  font-variant-numeric: tabular-nums;
}
.muted {
  color: var(--ink-3);
  font-size: 12px;
}
</style>
