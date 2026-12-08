<template>
  <AppModal :open="open" :title="title" :subtitle="meta?.label ?? ''" @close="close">
    <div class="body">
      <ErrorState v-if="errorText" :title="title + '失败'" :message="errorText" @retry="submit" />

      <p v-if="meta" class="note">{{ meta.note }}</p>

      <label class="fld">
        <span>OJ 用户名</span>
        <input
          v-model.trim="username"
          name="oj_username"
          :placeholder="meta?.usernamePlaceholder ?? ''"
          :disabled="submitting"
          data-testid="oj-username"
          @keyup.enter="submit"
        />
        <em v-if="fieldError" class="err">{{ fieldError }}</em>
      </label>

      <p v-if="meta?.needsPlugin" class="warn" data-testid="plugin-hint">
        该平台只能通过浏览器插件同步：绑定后请在插件里完成授权与同步。
      </p>
      <p v-if="isRebind" class="warn">
        换绑会重新校验并重跑该平台的全量同步（历史数据不会重复计数）。
      </p>
    </div>
    <template #footer>
      <AppButton size="sm" :disabled="submitting" @click="close">取消</AppButton>
      <AppButton
        size="sm"
        variant="primary"
        :disabled="submitting"
        data-testid="oj-submit"
        @click="submit"
      >
        {{ submitting ? "提交中…" : confirmText }}
      </AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/**
 * 绑定 / 换绑弹窗（W3e-01）。
 *
 * 真正的请求由父页面通过 submitHandler 注入（保证页面列表与弹窗共用同一份状态），
 * 弹窗只负责校验、busy 与错误展示；返回空串表示成功。
 */
import { computed, ref, watch } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import { checkOjUsername, type PlatformMeta } from "../constants"
import type { OJAccount } from "../api"

const props = defineProps<{
  open: boolean
  meta: PlatformMeta | null
  /** 换绑时传入目标绑定；绑定为 null */
  account: OJAccount | null
  /** 提交回调：返回错误文案（空串=成功） */
  submitHandler: (username: string) => Promise<string>
}>()

const emit = defineEmits<{ close: []; done: [] }>()

const username = ref("")
const submitting = ref(false)
const errorText = ref("")
const fieldError = ref("")

const isRebind = computed(() => props.account !== null)
const title = computed(() => (isRebind.value ? "换绑 OJ 账号" : "绑定 OJ 账号"))
const confirmText = computed(() => (isRebind.value ? "确认换绑" : "确认绑定"))

watch(
  () => [props.open, props.account?.id, props.meta?.platform] as const,
  ([open]) => {
    if (!open) return
    username.value = props.account?.username ?? ""
    errorText.value = ""
    fieldError.value = ""
    submitting.value = false
  },
)

const close = (): void => {
  if (submitting.value) return
  emit("close")
}

const submit = async (): Promise<void> => {
  if (submitting.value) return
  const check = checkOjUsername(username.value)
  fieldError.value = check.error
  if (!check.ok) return
  submitting.value = true
  errorText.value = ""
  const message = await props.submitHandler(username.value)
  submitting.value = false
  if (message) {
    errorText.value = message
    return
  }
  emit("done")
}
</script>

<style scoped>
.body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.note {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-2);
}
input {
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink);
  font-family: var(--font);
  font-size: 13px;
}
.err {
  color: var(--bad);
  font-size: 12px;
  font-style: normal;
}
.warn {
  margin: 0;
  font-size: 12px;
  color: var(--warn);
}
</style>
