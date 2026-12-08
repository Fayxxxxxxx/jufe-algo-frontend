<template>
  <OpsDrawer
    :open="open"
    title="编辑系统配置"
    :subtitle="configKey"
    :close-on-backdrop="false"
    @close="$emit('close')"
  >
    <div class="body">
      <p class="sensitive" data-testid="config-sensitive-note">
        值含敏感信息，仅管理员可见；保存为整值替换并立即生效，同时写入审计（只记 key，不记 value）。
      </p>

      <LoadingState v-if="loading" title="正在读取配置值" :height="80" />
      <ErrorState v-else-if="error" title="读取配置失败" :message="error" @retry="$emit('retry')" />

      <template v-else>
        <p v-if="hint" class="hint" data-testid="config-hint">{{ hint }}</p>

        <label class="fld">
          <span>配置值（JSON 对象，整值替换）</span>
          <textarea
            class="json mono"
            rows="12"
            spellcheck="false"
            data-testid="config-editor"
            :value="modelValue"
            @input="onInput"
          ></textarea>
        </label>

        <p v-if="fieldError" class="field-err" role="alert" data-testid="config-field-error">
          {{ fieldError }}
        </p>
        <p v-if="saveError" class="bad" data-testid="config-save-error">{{ saveError }}</p>

        <p v-if="detail" class="muted meta">
          最近更新 {{ formatAuditTime(detail.updated_at) }} ·
          <span class="mono break">{{ detail.updated_by || "系统" }}</span>
        </p>
      </template>
    </div>

    <template #footer>
      <AppButton size="sm" :disabled="saving" data-testid="config-cancel" @click="$emit('close')">
        取消
      </AppButton>
      <AppButton
        size="sm"
        variant="primary"
        :disabled="saving || loading || !!error"
        data-testid="config-save"
        @click="$emit('save')"
      >
        {{ saving ? "保存中…" : "保存" }}
      </AppButton>
    </template>
  </OpsDrawer>
</template>

<script setup lang="ts">
/**
 * 系统配置编辑抽屉：GET 单键（含 value）→ textarea JSON 编辑器 → 保存。
 *
 * - 已知键（register.invite_code.teacher）显示结构提示，提交前由 useSystemConfigs 做形状校验；
 * - JSON 语法/形状错误归到字段错误（textarea 下方），保存前的二次确认由页面负责；
 * - 抽屉不接收列表行的 value（列表本来就没有），只在打开时读单键。
 */
import { computed } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import OpsDrawer from "./OpsDrawer.vue"
import { systemConfigHint } from "../configValue"
import { formatAuditTime } from "../format"
import type { SystemConfig } from "../api"

const props = withDefaults(
  defineProps<{
    open: boolean
    configKey: string
    /** 单键读取结果（含 value 与 updated_at/updated_by）；未加载为 null */
    detail: SystemConfig | null
    /** JSON 编辑器文本 */
    modelValue: string
    loading?: boolean
    error?: string
    fieldError?: string
    saveError?: string
    saving?: boolean
  }>(),
  {
    loading: false,
    error: "",
    fieldError: "",
    saveError: "",
    saving: false,
  },
)

const emit = defineEmits<{
  "update:modelValue": [value: string]
  close: []
  retry: []
  save: []
}>()

const hint = computed(() => systemConfigHint(props.configKey))

const onInput = (event: Event): void => {
  emit("update:modelValue", (event.target as HTMLTextAreaElement).value)
}
</script>

<style scoped>
.body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.sensitive {
  margin: 0;
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: color-mix(in srgb, var(--warn) 12%, transparent);
  color: var(--warn);
  font-size: 12px;
  line-height: 18px;
}
.hint {
  margin: 0;
  padding: 8px 12px;
  border: 1px solid var(--line-soft);
  border-radius: var(--r-ctl);
  background: var(--card-2);
  color: var(--ink-2);
  font-size: 12px;
  line-height: 18px;
  overflow-wrap: anywhere;
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 12px;
  color: var(--ink-3);
}
.json {
  width: 100%;
  min-height: 200px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink);
  font-size: 13px;
  line-height: 1.6;
  resize: vertical;
}
.json:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
}
.field-err {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
  line-height: 18px;
}
.bad {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
  line-height: 18px;
}
.muted {
  color: var(--ink-3);
  font-size: 12px;
}
.meta {
  margin: 0;
}
.break {
  overflow-wrap: anywhere;
}
</style>
