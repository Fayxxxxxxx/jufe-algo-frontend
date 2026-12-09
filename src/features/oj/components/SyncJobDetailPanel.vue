<template>
  <AppModal
    :open="open"
    title="同步作业"
    :subtitle="job ? syncJobKindText(job.kind) + ' · ' + job.id.slice(0, 8) : ''"
    @close="$emit('close')"
  >
    <div class="body">
      <ErrorState
        v-if="pollError"
        title="同步作业读取失败"
        :message="pollError"
        @retry="$emit('refresh')"
      />

      <LoadingState v-if="!job" title="正在读取作业" subtitle="" :height="80" />

      <template v-else>
        <div class="head">
          <span class="st" :class="syncJobStatusTone(job.status)">{{
            syncJobStatusText(job.status)
          }}</span>
          <span class="muted">{{ job.platform ? platformLabelOf(job.platform) : "全部平台" }}</span>
        </div>

        <dl class="rows">
          <div class="row">
            <dt>创建</dt>
            <dd>{{ formatMonthDayTime(job.created_at) }}</dd>
          </div>
          <div class="row">
            <dt>开始</dt>
            <dd>{{ formatMonthDayTime(job.started_at) }}</dd>
          </div>
          <div class="row">
            <dt>结束</dt>
            <dd>{{ formatMonthDayTime(job.finished_at) }}</dd>
          </div>
          <div class="row">
            <dt>耗时</dt>
            <dd class="num">{{ syncJobDurationText(job) }}</dd>
          </div>
        </dl>

        <p v-if="failureText" class="bad" data-testid="job-error">{{ failureText }}</p>
      </template>
    </div>
    <template #footer>
      <AppButton size="sm" :disabled="polling" @click="$emit('refresh')">立即刷新</AppButton>
      <AppButton size="sm" variant="primary" @click="$emit('close')">关闭</AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/**
 * 同步作业详情面板（W3e-06）：耗时与失败原因统一口径，未完成显示「—」；
 * 只呈现作业状态与失败原因，不在界面上解释轮询/自动刷新。
 */
import { computed } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import { platformLabelOf } from "@/shared/utils/platform"
import { syncFailureText } from "../constants"
import {
  syncJobDurationText,
  syncJobKindText,
  syncJobStatusText,
  syncJobStatusTone,
} from "../useSyncJobs"
import type { SyncJob } from "../api"

const props = withDefaults(
  defineProps<{
    open: boolean
    job: SyncJob | null
    polling?: boolean
    pausedByHidden?: boolean
    pollError?: string
    pollIntervalSeconds?: number
  }>(),
  { polling: false, pausedByHidden: false, pollError: "", pollIntervalSeconds: 5 },
)

defineEmits<{ close: []; refresh: []; stop: [] }>()

const failureText = computed(() =>
  syncFailureText(props.job?.error_message || props.job?.error_code),
)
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
  min-width: 44px;
}
.row dd {
  margin: 0;
  color: var(--ink);
}
.num {
  font-variant-numeric: tabular-nums;
}
.muted {
  color: var(--ink-3);
  font-size: 12px;
}
.bad {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
}
</style>
