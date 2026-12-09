<template>
  <section class="page">
    <header class="page-h">
      <div>
        <h1 class="h1">训练</h1>
        <p class="sub">热力图与趋势全部来自统计服务（OJD）；力扣只有生涯汇总，时间窗不含力扣。</p>
      </div>
      <AppButton size="sm" :disabled="loadingAll" data-testid="training-refresh" @click="reload">
        刷新
      </AppButton>
    </header>

    <StatsSummaryCard
      :statistics="statistics"
      :loading="statisticsLoading"
      :error-text="statisticsError"
      @retry="loadStatistics"
    />

    <StatsHeatmapCard
      :heatmap="heatmap"
      :mode="heatmapMode"
      :loading="heatmapLoading"
      :error-text="heatmapError"
      @retry="loadHeatmap(heatmapMode)"
      @mode="loadHeatmap"
    />

    <section class="card" data-testid="training-trend">
      <div class="card-h">
        <div class="card-t">近 12 个月提交趋势</div>
        <div class="card-s">按热力图日数据按月汇总（展示用，不改统计口径）</div>
      </div>
      <div class="card-b">
        <ErrorState
          v-if="heatmapError"
          title="趋势加载失败"
          :message="heatmapError"
          @retry="loadHeatmap(heatmapMode)"
        />
        <LoadingState v-else-if="heatmapLoading" title="正在汇总趋势" subtitle="" :height="120" />
        <EmptyState
          v-else-if="trend.length === 0"
          title="还没有可展示的趋势"
          description="同步一次 OJ 数据后，这里会按月份汇总提交量"
          icon="inbox"
        />
        <template v-else>
          <div class="bars" role="group" tabindex="0" :aria-label="'月度提交趋势（可横向滚动）'">
            <div v-for="month in trend" :key="month.key" class="bar-col">
              <div class="bar-track">
                <span
                  class="bar"
                  :style="{ height: barHeight(month.submits) }"
                  :title="month.label + '：' + month.submits + ' 次提交'"
                  aria-hidden="true"
                ></span>
              </div>
              <span class="bar-label" :title="month.label">{{ month.short }}</span>
            </div>
          </div>
          <p class="note" data-testid="training-trend-note">{{ trendSummary }}</p>
        </template>
      </div>
    </section>
  </section>
</template>

<script setup lang="ts">
/**
 * 训练页（P05）：热力图与趋势。
 *
 * - 数据只来自 OJD 的 statistics / heatmap；趋势是「同一份 heatmap days 的按月展示」，
 *   不引入第二套统计口径（力扣日 AC 不可用时只按提交数汇总，并在注脚说明）。
 * - 五态：加载（各卡内）、错误（卡内重试）、空（空态 + 出口）、无权限（接口 403 由卡内错误态给提示）、
 *   长文本（标题/说明 title）。
 */
import { computed, onMounted } from "vue"
import { useAuthStore } from "@/shared/stores/auth"
import AppButton from "@/shared/ui/AppButton.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import { StatsHeatmapCard, StatsSummaryCard, useUserStats } from "@/features/stats"
import { heatmapAcUnavailable } from "@/features/stats"

const auth = useAuthStore()
const {
  statistics,
  statisticsLoading,
  statisticsError,
  heatmap,
  heatmapLoading,
  heatmapError,
  heatmapMode,
  loadStatistics,
  loadHeatmap,
  loadAll,
} = useUserStats(() => auth.user?.id ?? null)

const loadingAll = computed(() => statisticsLoading.value || heatmapLoading.value)

interface TrendMonth {
  key: string
  short: string
  label: string
  submits: number
}

/** 最近 12 个月（按 heatmap.days 的月份分组；缺数据的月份也保留为 0，便于看连续趋势） */
const trend = computed<TrendMonth[]>(() => {
  const days = heatmap.value?.days ?? []
  if (!days.length) return []
  const buckets = new Map<string, number>()
  for (const day of days) {
    const key = day.date.slice(0, 7)
    buckets.set(key, (buckets.get(key) ?? 0) + day.submits)
  }
  const keys = [...buckets.keys()].sort()
  const recent = keys.slice(-12)
  return recent.map((key) => {
    const [year, month] = key.split("-")
    return {
      key,
      short: month + "月",
      label: year + " 年 " + month + " 月",
      submits: buckets.get(key) ?? 0,
    }
  })
})

const maxSubmits = computed(() => Math.max(1, ...trend.value.map((item) => item.submits)))
const barHeight = (submits: number): string => {
  const percent = Math.round((submits / maxSubmits.value) * 100)
  return Math.max(2, percent) + "%"
}
const totalSubmits = computed(() => trend.value.reduce((sum, item) => sum + item.submits, 0))
const trendSummary = computed(
  () =>
    "近 " +
    trend.value.length +
    " 个月合计提交 " +
    totalSubmits.value +
    " 次" +
    (heatmapAcUnavailable(heatmap.value?.availability)
      ? "；力扣每日 AC 明细不可用，趋势按提交数展示"
      : ""),
)

const reload = (): void => {
  void loadAll()
}

onMounted(() => {
  void loadAll()
})
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 1200px;
}
.page-h {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.h1 {
  margin: 0 0 4px;
  font-size: 20px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}
.sub {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
.bars {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  min-height: 160px;
  overflow-x: auto;
  padding-bottom: 4px;
}
.bar-col {
  flex: 1 0 40px;
  min-width: 40px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}
.bar-track {
  width: 100%;
  height: 132px;
  display: flex;
  align-items: flex-end;
  border-radius: var(--r-ctl);
  background: var(--card-2);
  overflow: hidden;
}
.bar {
  display: block;
  width: 100%;
  min-height: 2px;
  border-radius: var(--r-ctl) var(--r-ctl) 0 0;
  background: var(--accent);
}
.bar-label {
  font-size: 12px;
  color: var(--ink-3);
  white-space: nowrap;
}
.note {
  margin: 12px 0 0;
  font-size: 12px;
  color: var(--ink-2);
  overflow-wrap: anywhere;
}
@media (max-width: 640px) {
  .bars {
    gap: 4px;
  }
  .bar-col {
    flex-basis: 32px;
    min-width: 32px;
  }
  .bar-track {
    height: 104px;
  }
}
</style>
