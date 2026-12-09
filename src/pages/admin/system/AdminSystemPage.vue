<template>
  <section class="page">
    <PageHeader :crumbs="crumbs">
      <AppButton
        size="sm"
        :disabled="healthLoading"
        data-testid="system-health-refresh"
        @click="loadHealth"
      >
        刷新
      </AppButton>
    </PageHeader>

    <NoPermission v-if="forbidden" description="只有管理员可以查看运维与系统页。" />

    <template v-else>
      <section class="card" data-testid="system-health-card">
        <div class="card-h">
          <div class="card-t">服务状态</div>
        </div>
        <div class="card-b">
          <LoadingState v-if="healthLoading" title="正在检查" subtitle="" :height="60" />
          <template v-else>
            <p class="health-line">
              <span class="st" :class="healthTone" data-testid="system-health-status">
                {{ healthLabel }}
              </span>
            </p>
            <p v-if="healthNote" class="note" data-testid="system-health-note">{{ healthNote }}</p>
          </template>
        </div>
      </section>

      <div class="card">
        <div class="card-b tabs-bar">
          <div class="seg-tabs" role="tablist" aria-label="运维与系统分区">
            <button
              type="button"
              class="t"
              :class="{ on: tab === 'logs' }"
              role="tab"
              :aria-selected="tab === 'logs'"
              data-testid="system-tab-logs"
              @click="switchTab('logs')"
            >
              操作日志
            </button>
            <button
              type="button"
              class="t"
              :class="{ on: tab === 'config' }"
              role="tab"
              :aria-selected="tab === 'config'"
              data-testid="system-tab-config"
              @click="switchTab('config')"
            >
              系统配置
            </button>
          </div>
        </div>
      </div>

      <AdminOperationLogsPage v-if="tab === 'logs'" embedded />
      <AdminSystemConfigsPage v-else embedded />
    </template>
  </section>
</template>

<script setup lang="ts">
/**
 * 运维与系统（A11）：服务状态 + 操作日志 + 系统配置。
 *
 * - 状态接口不在 OpenAPI 契约内，也不经 Nginx；只有拿到后端 JSON 才算正常，
 *   拿不到就显示「暂时无法获取服务状态」，不假装正常。
 * - 日志/配置复用原后台页组件（embedded 去掉各自页头），避免第三套实现。
 * - 分区状态同步到 query.tab，旧 /admin/operation-logs 与 /admin/system-configs 直接 redirect 到这里。
 */
import { computed, onMounted, ref, watch } from "vue"
import { useRoute, useRouter } from "vue-router"
import { fetchOpsHealth, type OpsHealth } from "@/features/admin-ops"
import AppButton from "@/shared/ui/AppButton.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import AdminOperationLogsPage from "@/pages/admin/operation-logs/AdminOperationLogsPage.vue"
import AdminSystemConfigsPage from "@/pages/admin/system-configs/AdminSystemConfigsPage.vue"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = [{ label: "后台", to: "/dashboard" }, { label: "运维与系统" }]

type TabKey = "logs" | "config"

const route = useRoute()
const router = useRouter()

const tab = ref<TabKey>(route.query.tab === "config" ? "config" : "logs")
const health = ref<OpsHealth | null>(null)
const healthLoading = ref(true)
const forbidden = ref(false)

const healthStatus = computed(() => health.value?.status ?? 0)
const healthLabel = computed(() => {
  if (!health.value) return "未知"
  if (health.value.ok) return "正常"
  if (health.value.status === 0) return "不可达"
  return health.value.status === 503 ? "降级" : "异常"
})
const healthTone = computed(() => {
  if (!health.value) return "none"
  if (health.value.ok) return "ok"
  return health.value.status === 503 ? "wait" : "bad"
})
const healthNote = computed(() => {
  const current = health.value
  if (!current || current.ok) return ""
  if (current.status === 403) return "当前账号无权查看服务状态。"
  if (current.status === 0) return "无法连接服务。"
  if (current.status === 503) return "服务降级。"
  return "暂时无法获取服务状态。"
})

const loadHealth = async (): Promise<void> => {
  healthLoading.value = true
  const result = await fetchOpsHealth()
  health.value = result
  healthLoading.value = false
}

const switchTab = (next: TabKey): void => {
  if (tab.value === next) return
  tab.value = next
  void router.replace({ path: "/dashboard/system", query: { tab: next } })
}

watch(
  () => route.query.tab,
  (value) => {
    tab.value = value === "config" ? "config" : "logs"
  },
)

onMounted(() => {
  void loadHealth()
})
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 1200px;
}
.health-line {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0;
}
.note {
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--ink-2);
  overflow-wrap: anywhere;
}
.tabs-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
</style>
