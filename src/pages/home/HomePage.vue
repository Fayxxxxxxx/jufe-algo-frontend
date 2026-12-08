<template>
  <section class="page">
    <header class="page-h">
      <div>
        <h1 class="h1">{{ greeting }}</h1>
        <p class="sub">生涯/本周/今日数据全部来自统计服务（OJD），前端不做二次口径。</p>
      </div>
      <AppButton size="sm" :disabled="loadingAll" data-testid="home-refresh" @click="reload">
        刷新
      </AppButton>
    </header>

    <div class="home-grid">
      <div class="home-main">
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
      </div>

      <aside class="home-side">
        <MyTasksCard />

        <PlatformStatsCard
          :platforms="platforms"
          :loading="platformsLoading"
          :error-text="platformsError"
          @retry="loadPlatforms"
        />
      </aside>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 首页（W3e-03，P04）：统计战报 + 365 天热力图 + 平台维度。
 *
 * 全部数据来自 OJD；力扣「无流水」在平台卡里显示「仅汇总」而不是 0
 * （availability + null 语义，见 features/stats/availability.ts）。
 */
import { computed, onMounted } from "vue"
import { useAuthStore } from "@/shared/stores/auth"
import {
  PlatformStatsCard,
  StatsHeatmapCard,
  StatsSummaryCard,
  useUserStats,
} from "@/features/stats"
import { MyTasksCard } from "@/features/task"
import AppButton from "@/shared/ui/AppButton.vue"

const auth = useAuthStore()
const {
  statistics,
  statisticsLoading,
  statisticsError,
  platforms,
  platformsLoading,
  platformsError,
  heatmap,
  heatmapLoading,
  heatmapError,
  heatmapMode,
  loadStatistics,
  loadPlatforms,
  loadHeatmap,
  loadAll,
} = useUserStats(() => auth.user?.id ?? null)

const greeting = computed(() => {
  const name = auth.user?.name?.trim()
  return name ? name + " 的训练概览" : "训练概览"
})

const loadingAll = computed(
  () => statisticsLoading.value || platformsLoading.value || heatmapLoading.value,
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
.home-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: 16px;
  align-items: start;
}
.home-main,
.home-side {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}
@media (max-width: 1024px) {
  .home-grid {
    grid-template-columns: minmax(0, 1fr);
  }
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
</style>
