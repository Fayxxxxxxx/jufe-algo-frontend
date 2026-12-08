<template>
  <AppModal
    :open="open"
    :title="mode === 'approve' ? '通过投稿' : '驳回投稿'"
    :subtitle="articleTitle"
    :width="480"
    @close="onClose"
  >
    <div v-if="mode === 'approve'" class="approve">
      <p>确认通过这篇投稿？通过后立即发布，作者会看到「已发布」状态。</p>
    </div>

    <div v-else class="reject">
      <label class="fld">
        <span>驳回理由（必填，≤500 字，作者可见）</span>
        <textarea
          v-model="reason"
          class="textarea"
          rows="4"
          :maxlength="CULTURE_REJECT_REASON_MAX"
          placeholder="请说明具体问题，便于作者修改后重新提交"
          data-testid="review-dialog-reason"
        ></textarea>
      </label>
      <div class="counter muted num">
        {{ reason.trim().length }} / {{ CULTURE_REJECT_REASON_MAX }}
      </div>
      <p v-if="error" class="error" data-testid="review-dialog-error">{{ error }}</p>
    </div>

    <p v-if="serverError" class="error" data-testid="review-dialog-server-error">
      {{ serverError }}
    </p>

    <template #footer>
      <AppButton size="sm" :disabled="submitting" @click="onClose">取消</AppButton>
      <AppButton
        size="sm"
        :variant="mode === 'approve' ? 'primary' : 'danger'"
        :disabled="submitting"
        data-testid="review-dialog-submit"
        @click="onSubmit"
      >
        {{ submitting ? "提交中…" : mode === "approve" ? "通过并发布" : "确认驳回" }}
      </AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/**
 * 审核对话框（通过 / 驳回共用）。
 *
 * 驳回理由必填且 ≤500 字（契约：status=REJECTED 必须同时给 reject_reason，缺失 422）；
 * 客户端先拦空值与超长，避免把可避免的 422 打到后端。
 */
import { ref, watch } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import { CULTURE_REJECT_REASON_MAX } from "../constants"
import type { CultureReviewStatus } from "../api"

const props = withDefaults(
  defineProps<{
    open: boolean
    articleTitle: string
    mode: "approve" | "reject"
    submitting?: boolean
    serverError?: string
  }>(),
  { submitting: false, serverError: "" },
)

const emit = defineEmits<{
  close: []
  submit: [payload: { status: CultureReviewStatus; rejectReason: string }]
}>()

const reason = ref("")
const error = ref("")

watch(
  () => props.open,
  (open) => {
    if (!open) return
    reason.value = ""
    error.value = ""
  },
)

const onClose = (): void => {
  if (props.submitting) return
  emit("close")
}

const onSubmit = (): void => {
  if (props.submitting) return
  error.value = ""
  if (props.mode === "approve") {
    emit("submit", { status: "PUBLISHED", rejectReason: "" })
    return
  }
  const value = reason.value.trim()
  if (!value) {
    error.value = "请填写驳回理由"
    return
  }
  if (value.length > CULTURE_REJECT_REASON_MAX) {
    error.value = "驳回理由不能超过 " + CULTURE_REJECT_REASON_MAX + " 字"
    return
  }
  emit("submit", { status: "REJECTED", rejectReason: value })
}
</script>

<style scoped>
.approve p {
  margin: 0 0 12px;
  line-height: 1.8;
}

.reject {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.fld {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-2);
}

.textarea {
  width: 100%;
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--bg);
  color: var(--ink);
  font-family: var(--font);
  font-size: 13px;
  line-height: 1.7;
  resize: vertical;
}

.textarea:focus {
  border-color: var(--accent);
}

.counter {
  text-align: right;
}

.error {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
  line-height: 18px;
}

.muted {
  color: var(--ink-3);
  font-size: 12px;
}
</style>
