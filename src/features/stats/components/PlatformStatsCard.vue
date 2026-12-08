<template>
  <section class="card" data-testid="stats-platforms">
    <div class="card-h">
      <div class="card-t">平台维度</div>
      <div class="card-s">力扣只有生涯汇总，没有提交流水与每日明细</div>
    </div>
    <div class="card-b">
      <ErrorState
        v-if="errorText"
        title="平台统计加载失败"
        :message="errorText"
        @retry="$emit('retry')"
      />

      <LoadingState v-else-if="loading" title="正在读取平台统计" subtitle="" :height="90" />

      <AppTable
        v-else
        :columns="columns"
        :rows="rows"
        :row-key="(row) => String(row.platform ?? '')"
        empty-title="还没有绑定任何平台"
        empty-description="先去 OJ 绑定页绑定账号"
      >
        <template #cell-platform="{ row }">
          <span class="pf">
            <i class="pdot" :data-platform="String(row.platform)" aria-hidden="true"></i>
            {{ platformLabelOf(String(row.platform)) }}
          </span>
        </template>
        <template #cell-bound="{ row }">
          <span class="st" :class="row.bound ? 'ok' : 'none'">{{
            row.bound ? "已绑定" : "未绑定"
          }}</span>
        </template>
        <template #cell-ac="{ row }">
          <span class="num" data-testid="platform-ac">{{ row.acText }}</span>
        </template>
        <template #cell-submit="{ row }">
          <!-- 力扣：无流水 → 「仅汇总」；绝不渲染成 0 -->
          <span
            class="num"
            :class="{ aggregate: row.aggregateOnly }"
            data-testid="platform-submit"
            >{{ row.submitText }}</span
          >
        </template>
        <template #cell-daily="{ row }">
          <span data-testid="platform-daily">{{ row.dailyText }}</span>
        </template>
      </AppTable>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 平台维度卡（W3e-03）。
 *
 * 语义锁定：力扣 submit_history_available=false → 提交列显示「仅汇总」；
 * 日明细不可得 → 「仅汇总」；缺失数值一律「—」。**不出现 0 兜底**。
 */
import { computed } from "vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import { platformLabelOf } from "@/shared/utils/platform"
import {
  AGGREGATE_ONLY_TEXT,
  isAggregateOnly,
  nullableCountText,
  platformAcText,
  platformSubmitText,
  UNAVAILABLE_TEXT,
} from "../availability"
import type { PlatformStatisticsList } from "../api"

const props = withDefaults(
  defineProps<{
    platforms: PlatformStatisticsList | null
    loading?: boolean
    errorText?: string
  }>(),
  { loading: false, errorText: "" },
)

defineEmits<{ retry: [] }>()

const columns: TableColumn[] = [
  { key: "platform", title: "平台" },
  { key: "bound", title: "绑定" },
  { key: "ac", title: "AC", align: "right" },
  { key: "submit", title: "提交", align: "right" },
  { key: "daily", title: "每日明细" },
]

const rows = computed<Record<string, unknown>[]>(() =>
  (props.platforms?.items ?? []).map((stat) => {
    const aggregateOnly = isAggregateOnly(stat)
    return {
      platform: stat.platform,
      bound: stat.bound,
      acText: platformAcText(stat),
      submitText: platformSubmitText(stat),
      dailyText:
        stat.daily_ac_available === false
          ? AGGREGATE_ONLY_TEXT
          : stat.daily_ac_available === true
            ? "可用"
            : UNAVAILABLE_TEXT,
      aggregateOnly,
    }
  }),
)

void nullableCountText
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
}
.pf {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--ink-2);
}
.pdot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  display: inline-block;
  background: var(--ink-3);
}
.pdot[data-platform="CODEFORCES"] {
  background: var(--oj-codeforces);
}
.pdot[data-platform="ATCODER"] {
  background: var(--oj-atcoder);
}
.pdot[data-platform="NOWCODER"] {
  background: var(--oj-nowcoder);
}
.pdot[data-platform="LUOGU"] {
  background: var(--oj-luogu);
}
.pdot[data-platform="LEETCODE"] {
  background: var(--oj-leetcode);
}
.pdot[data-platform="QOJ"] {
  background: var(--oj-qoj);
}
.num {
  font-variant-numeric: tabular-nums;
}
.aggregate {
  color: var(--ink-3);
}
</style>
