<template>
  <div class="matrix">
    <p v-if="!matrix.official_rank_available" class="note" data-testid="official-rank-note">
      {{ OFFICIAL_RANK_UNAVAILABLE_NOTE }}
    </p>

    <AppTable
      :columns="columns"
      :rows="rows"
      :loading="loading"
      :row-key="(row) => String(row.user_id ?? '')"
      empty-title="这场比赛还没有站内提交"
      empty-description="站内榜只统计已绑定的本站用户"
    >
      <template #cell-name="{ row }">
        <LongText :text="String(row.name ?? '') || String(row.username ?? '')" />
      </template>
      <template #cell-class="{ row }">
        <LongText :text="String(row.class_name ?? '') || '—'" />
      </template>
      <template #cell-ac="{ row }">
        <span class="num">{{ nullableCountText(row.ac_count as number) }}</span>
      </template>
      <template #cell-rank="{ row }">
        <span class="num">{{ nullableCountText(row.rank as number | null | undefined) }}</span>
      </template>
      <template #cell-official="{ row }">
        <!-- 官方名次不可得时必须「—」，绝不能是 0（契约：null = 平台不提供） -->
        <span class="num" data-testid="official-rank">{{
          officialRankText(row.official_rank as number | null | undefined)
        }}</span>
      </template>
    </AppTable>

    <div class="problems">
      <span class="label">题目 AC 人数：</span>
      <span v-for="problem in matrix.problems" :key="problem.problem_key" class="problem">
        <LongText :text="problem.problem_name || problem.problem_key" />
        <b class="num">{{ nullableCountText(problem.ac_count) }}</b>
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 比赛站内榜（W3e-05）。
 *
 * 契约：official_rank_available=false 时 official_rank 为 **null 而不是 0**；
 * 本组件统一用 shared/utils/nullable 的 officialRankText → 「—」，不会渲染成 0。
 */
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import { nullableCountText, officialRankText } from "@/shared/utils/nullable"
import { OFFICIAL_RANK_UNAVAILABLE_NOTE } from "../constants"
import type { ContestMatrix } from "../api"

const props = withDefaults(
  defineProps<{
    matrix: ContestMatrix
    loading?: boolean
  }>(),
  { loading: false },
)

const columns: TableColumn[] = [
  { key: "name", title: "姓名" },
  { key: "class", title: "班级" },
  { key: "ac", title: "AC 题数", align: "right" },
  { key: "rank", title: "站内排名", align: "right" },
  { key: "official", title: "官方名次", align: "right" },
]

const rows = (props.matrix.rows ?? []) as unknown as Record<string, unknown>[]
</script>

<style scoped>
.matrix {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.note {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
.num {
  font-variant-numeric: tabular-nums;
}
.problems {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 14px;
  font-size: 12px;
  color: var(--ink-2);
}
.label {
  color: var(--ink-3);
}
.problem {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 240px;
}
.problem b {
  color: var(--ink);
}
</style>
