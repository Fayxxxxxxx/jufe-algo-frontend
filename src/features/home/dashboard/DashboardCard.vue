<template>
  <section class="card" data-testid="home-dashboard">
    <div class="card-h">
      <div class="card-t">仪表盘</div>
      <div class="card-s">来自统计服务</div>
    </div>
    <div class="card-b">
      <ErrorState v-if="errorText" title="仪表盘加载失败" :message="errorText" @retry="load" />

      <LoadingState v-else-if="loading" title="正在读取仪表盘" subtitle="" :height="72" />

      <EmptyState
        v-else-if="isEmpty"
        title="还没有刷题数据"
        description="绑定 OJ 账号并同步后，这里会显示你的 AC 数据"
        icon="inbox"
      />

      <template v-else>
        <div class="metrics" data-testid="home-dashboard-metrics">
          <template v-for="(item, index) in metricItems" :key="item.key">
            <span v-if="index > 0" class="sep" aria-hidden="true"></span>
            <div class="m">
              <span>{{ item.label }}</span>
              <b class="num" :data-testid="item.testId">{{ item.value }}</b>
            </div>
          </template>
        </div>
        <p v-if="excludedNote" class="note" data-testid="dashboard-availability-note">
          {{ excludedNote }}
        </p>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 首页仪表盘卡：只渲染后端返回的字段。
 *
 * AC 率由后端算好（period_ac_rate，ratio），这里只做百分比格式化，不二次计算；
 * 缺失（分母 0 → null）显示「—」，不做 0 兜底。
 */
import { computed, onMounted } from "vue"
import { useAuthStore } from "@/shared/stores/auth"
import { formatRatioPercent } from "@/shared/utils/datetime"
import { platformLabelOf } from "@/shared/utils/platform"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import { useDashboard } from "./useDashboard"

interface MetricItem {
  key: string
  label: string
  value: number | string
  testId: string
}

const auth = useAuthStore()
const { metrics, loading, errorText, isEmpty, load } = useDashboard(() => auth.user?.id ?? null)

const metricItems = computed<MetricItem[]>(() => {
  const items: MetricItem[] = []
  const push = (
    key: string,
    label: string,
    value: number | string | null,
    testId: string,
    missingText = "",
  ): void => {
    if (value !== null) items.push({ key, label, value, testId })
    else if (missingText) items.push({ key, label, value: missingText, testId })
  }
  push("today", "今日 AC", metrics.value?.todayAc ?? null, "dashboard-today-ac")
  push("week", "本周 AC", metrics.value?.weekAc ?? null, "dashboard-week-ac")
  // 契约里有 period_submits（WEEK 响应）；缺失时显示「—」，不当 0
  push(
    "week-submits",
    "本周提交",
    metrics.value?.weekSubmits ?? null,
    "dashboard-week-submits",
    "—",
  )
  // AC 率由后端算好（ratio）；null（0 分母）显示「—」，不在前端二次计算
  push(
    "week-rate",
    "本周 AC 率",
    formatRatioPercent(metrics.value?.weekAcRate ?? null),
    "dashboard-week-rate",
  )
  push("career", "生涯 AC", metrics.value?.careerAc ?? null, "dashboard-career-ac")
  return items
})

const excludedNote = computed(() => {
  const platforms = metrics.value?.excludedPlatforms ?? []
  if (!platforms.length) return ""
  return (
    platforms.map((platform) => platformLabelOf(platform)).join("、") +
    " 没有逐日明细，今日 / 本周 AC 不含这些平台。"
  )
})

onMounted(() => {
  void load()
})
</script>

<style scoped>
.metrics {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 20px;
  min-height: 56px;
}
.sep {
  width: 1px;
  height: 28px;
  background: var(--line-soft);
  flex: none;
}
@media (max-width: 640px) {
  .metrics {
    gap: 8px 12px;
  }
  .m {
    flex: 1 1 auto;
  }
  .sep {
    display: none;
  }
}
</style>
