<template>
  <section class="page">
    <header class="page-h">
      <div>
        <h1 class="h1">运维与系统</h1>
        <p class="sub">/healthz 探活 · 后台操作日志（脱敏只读）· 系统配置（敏感值不回显）。</p>
      </div>
      <div class="acts">
        <AppButton
          size="sm"
          :disabled="healthLoading"
          data-testid="system-health-refresh"
          @click="loadHealth"
        >
          重新探活
        </AppButton>
      </div>
    </header>

    <NoPermission v-if="forbidden" description="只有管理员可以查看运维与系统页。" />

    <template v-else>
      <section class="card" data-testid="system-health-card">
        <div class="card-h">
          <div class="card-t">服务探活</div>
          <div class="card-s">GET /healthz（非 OpenAPI 契约；Nginx 当前只反代 /api/*）</div>
        </div>
        <div class="card-b">
          <LoadingState v-if="healthLoading" title="正在探活" subtitle="" :height="60" />
          <template v-else>
            <p class="health-line">
              <span class="st" :class="healthTone" data-testid="system-health-status">
                {{ healthLabel }}
              </span>
              <span class="mono" data-testid="system-health-code">HTTP {{ healthStatus }}</span>
            </p>
            <pre v-if="healthJson" class="json" data-testid="system-health-body">{{
              healthJson
            }}</pre>
            <p v-else class="note" data-testid="system-health-note">{{ healthNote }}</p>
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
          <span class="muted">两个分区复用原后台页组件（embedded 模式不带各自页头）</span>
        </div>
      </div>

      <AdminOperationLogsPage v-if="tab === 'logs'" embedded />
      <AdminSystemConfigsPage v-else embedded />
    </template>
  </section>
</template>

<script setup lang="ts">
/**
 * 运维与系统（A11）：/healthz 状态 + 操作日志 + 系统配置。
 *
 * - /healthz 不在 OpenAPI 契约内（root.yaml 头注 W0-14），也未被 Nginx 反代：
 *   只有「HTTP 2xx 且能解析出 JSON」才算探活成功；否则提示网关未暴露，不假装正常。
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

type TabKey = "logs" | "config"

const route = useRoute()
const router = useRouter()

const tab = ref<TabKey>(route.query.tab === "config" ? "config" : "logs")
const health = ref<OpsHealth | null>(null)
const healthLoading = ref(true)
const forbidden = ref(false)

const healthStatus = computed(() => health.value?.status ?? 0)
const healthJson = computed(() =>
  health.value?.json ? JSON.stringify(health.value.json, null, 2) : "",
)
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
  if (!current) return "尚未探活"
  if (current.status === 403) return "当前账号无权访问探活端点（仅本机/内网或管理员）。"
  if (current.status === 0) return "探活请求失败：网络错误或网关拒绝。"
  return (
    "没有拿到后端 JSON（HTTP " +
    current.status +
    "）：Nginx 当前只反代 /api/*，/healthz 可能落到 SPA 兜底页；请在本机或内网直接访问 /healthz。"
  )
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
.acts {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.health-line {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0;
}
.mono {
  font-family: var(--mono);
  font-size: 12px;
  color: var(--ink-2);
}
.json {
  margin: 12px 0 0;
  padding: 12px;
  max-height: 240px;
  overflow: auto;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card-2);
  color: var(--ink-2);
  font-family: var(--mono);
  font-size: 12px;
  line-height: 18px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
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
.muted {
  font-size: 12px;
  color: var(--ink-3);
}
</style>
