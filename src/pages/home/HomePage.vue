<template>
  <section class="page">
    <PageHeader :crumbs="crumbs">
      <AppButton size="sm" :disabled="loadingAll" data-testid="home-refresh" @click="reload">
        刷新
      </AppButton>
    </PageHeader>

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
import PageHeader from "@/shared/ui/PageHeader.vue"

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

const crumbs = [{ label: "主页" }]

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
</style>
