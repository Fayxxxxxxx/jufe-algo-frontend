<template>
  <AppModal
    :open="open"
    :title="'同步状态：' + (meta?.label ?? '')"
    :subtitle="state?.account_id ? '绑定 ' + state.account_id : ''"
    @close="$emit('close')"
  >
    <div class="body">
      <ErrorState
        v-if="errorText"
        title="同步状态读取失败"
        :message="errorText"
        @retry="emit('refresh')"
      />

      <LoadingState
        v-else-if="loading && !state"
        title="正在读取同步状态"
        subtitle=""
        :height="72"
      />

      <template v-else-if="state">
        <div class="head">
          <span class="st" :class="tone">{{ statusText }}</span>
          <span class="mode">{{ syncModeText(state.mode) }}</span>
          <span v-if="paused" class="muted" data-testid="paused-hint"
            >页面不可见时已暂停自动刷新</span
          >
        </div>

        <dl class="rows">
          <div class="row">
            <dt>进度标记</dt>
            <dd class="mono">{{ state.checkpoint || "—" }}</dd>
          </div>
          <div class="row">
            <dt>待全量同步</dt>
            <dd>{{ state.pending_full_sync ? "是（换绑后重跑）" : "否" }}</dd>
          </div>
          <div class="row">
            <dt>上次开始</dt>
            <dd>{{ formatMonthDayTime(state.last_started_at) }}</dd>
          </div>
          <div class="row">
            <dt>上次成功</dt>
            <dd>{{ formatMonthDayTime(state.last_success_at) }}</dd>
          </div>
          <div class="row">
            <dt>抓取条数</dt>
            <dd class="num">{{ state.last_fetched_count ?? "—" }}</dd>
          </div>
          <div class="row">
            <dt>连续失败</dt>
            <dd class="num">{{ state.consecutive_failure }}</dd>
          </div>
        </dl>

        <p v-if="state.last_error" class="bad" data-testid="sync-error">{{ state.last_error }}</p>
        <p v-if="isSyncing(state.status)" class="tips">
          正在同步：每 2 秒自动刷新一次；同步结束后会自动停止。
        </p>
        <p v-else-if="state.status === 'FAILED'" class="tips">
          同步失败不会自动重试（平台风控/人机验证需先在平台手动完成）。
        </p>
      </template>
    </div>
    <template #footer>
      <AppButton size="sm" :disabled="loading" @click="emit('refresh')">立即刷新</AppButton>
      <AppButton
        v-if="polling"
        size="sm"
        variant="ghost"
        data-testid="stop-polling"
        @click="emit('stop')"
      >
        停止轮询
      </AppButton>
      <AppButton size="sm" variant="primary" @click="$emit('close')">关闭</AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/**
 * 同步状态面板（W3e-02）：数据来自 OJI 的 sync-state，不是 OJD 统计。
 * 轮询由 useSyncState 驱动：状态离开 QUEUED/RUNNING 自动停，页面隐藏暂停，可手动停止。
 */
import { computed } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import {
  isSyncing,
  syncModeText,
  syncStatusText,
  syncStatusTone,
  type PlatformMeta,
} from "../constants"
import type { SyncState } from "../api"

const props = defineProps<{
  open: boolean
  meta: PlatformMeta | null
  state: SyncState | null
  loading: boolean
  polling: boolean
  pausedByHidden: boolean
  errorText: string
}>()

const emit = defineEmits<{ close: []; refresh: []; stop: [] }>()

const statusText = computed(() => syncStatusText(props.state?.status))
const tone = computed(() => syncStatusTone(props.state?.status))
const paused = computed(() => props.pausedByHidden && props.polling)
</script>

<style scoped>
.body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.mode {
  font-size: 12px;
  color: var(--ink-2);
}
.rows {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 8px 16px;
}
.row {
  display: flex;
  gap: 8px;
  font-size: 13px;
}
.row dt {
  color: var(--ink-3);
  min-width: 68px;
}
.row dd {
  margin: 0;
  color: var(--ink);
}
.mono {
  font-family: var(--mono);
  font-size: 12px;
  word-break: break-all;
}
.num {
  font-variant-numeric: tabular-nums;
}
.bad {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
}
.tips {
  margin: 0;
  color: var(--ink-3);
  font-size: 12px;
}
.muted {
  color: var(--ink-3);
  font-size: 12px;
}
</style>
