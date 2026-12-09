<template>
  <section class="card" data-testid="stats-platforms">
    <div class="card-h">
      <div class="card-t">平台维度</div>
    </div>
    <div class="card-b">
      <ErrorState
        v-if="errorText"
        title="平台统计加载失败"
        :message="errorText"
        @retry="$emit('retry')"
      />

      <LoadingState v-else-if="loading" title="正在读取平台统计" subtitle="" :height="90" />

      <EmptyState
        v-else-if="rows.length === 0"
        title="还没有绑定账号"
        description="绑定 OJ 账号并同步一次后，这里会显示各平台统计"
        icon="inbox"
      >
        <AppButton
          size="sm"
          variant="primary"
          data-testid="platform-empty-bind"
          @click="$emit('bind')"
        >
          去绑定 OJ
        </AppButton>
      </EmptyState>

      <AppTable
        v-else
        :columns="columns"
        :rows="rows"
        :row-key="(row) => String(row.platform ?? '')"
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
          <!-- 力扣：无流水 → 「仅汇总」；未绑定 → 「—」；绝不渲染成 0 -->
          <span
            class="num"
            :class="{ aggregate: row.aggregateOnly }"
            data-testid="platform-submit"
            >{{ row.submitText }}</span
          >
        </template>
      </AppTable>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 平台维度卡（W3e-03）：平台 / 绑定 / AC / 提交四列。
 *
 * 语义锁定：力扣 submit_history_available=false → 提交列显示「仅汇总」；
 * 未绑定平台一律「—」；缺失数值一律「—」。**不出现 0 兜底**。
 * 空态给「去绑定 OJ」出口，跳转由页面消费 bind 事件完成。
 */
import { computed } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import { platformLabelOf } from "@/shared/utils/platform"
import { isAggregateOnly, platformAcText, platformSubmitText } from "../availability"
import type { PlatformStatisticsList } from "../api"

const props = withDefaults(
  defineProps<{
    platforms: PlatformStatisticsList | null
    loading?: boolean
    errorText?: string
  }>(),
  { loading: false, errorText: "" },
)

defineEmits<{ retry: []; bind: [] }>()

const columns: TableColumn[] = [
  { key: "platform", title: "平台" },
  { key: "bound", title: "绑定" },
  { key: "ac", title: "AC", align: "right" },
  { key: "submit", title: "提交", align: "right" },
]

const rows = computed<Record<string, unknown>[]>(() =>
  (props.platforms?.items ?? []).map((stat) => {
    const aggregateOnly = isAggregateOnly(stat)
    return {
      platform: stat.platform,
      bound: stat.bound,
      acText: platformAcText(stat),
      submitText: platformSubmitText(stat),
      aggregateOnly,
    }
  }),
)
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
