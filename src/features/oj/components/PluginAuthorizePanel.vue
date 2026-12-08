<template>
  <section class="card">
    <div class="card-h">
      <div class="card-t">发起插件授权</div>
      <div class="card-s">洛谷 / QOJ 只能由浏览器插件同步；授权在插件内完成</div>
    </div>
    <div class="card-b">
      <ErrorState v-if="errorText" title="发起授权失败" :message="errorText" @retry="submit" />

      <p class="tips" data-testid="no-assumption">
        本页不会自动检测你是否安装插件：请先确认浏览器已安装 JUFE Algo 同步脚本，再进行授权。
      </p>

      <label class="fld">
        <span>平台</span>
        <select v-model="platform" :disabled="busy" data-testid="auth-platform">
          <option value="LUOGU">洛谷</option>
          <option value="QOJ">QOJ</option>
        </select>
      </label>

      <div class="acts">
        <AppButton
          size="sm"
          variant="primary"
          :disabled="busy"
          data-testid="auth-create"
          @click="submit"
        >
          {{ busy ? "发起中…" : "发起授权" }}
        </AppButton>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 发起插件授权（W3e-02 / 08 §2.9）。
 * 成功后把一次性 grant 交给父页面展示（claim_code 只在内存里活一次）。
 */
import { ref } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import type { PluginAuthorizationGrant, PluginPlatform } from "../api"

const props = defineProps<{
  /** 发起回调：返回错误文案（空串=成功） */
  createHandler: (platform: PluginPlatform) => Promise<string>
}>()

const emit = defineEmits<{ created: [grant: PluginAuthorizationGrant | null] }>()

const platform = ref<PluginPlatform>("LUOGU")
const busy = ref(false)
const errorText = ref("")

const submit = async (): Promise<void> => {
  if (busy.value) return
  busy.value = true
  errorText.value = ""
  const message = await props.createHandler(platform.value)
  busy.value = false
  if (message) {
    errorText.value = message
    emit("created", null)
    return
  }
  emit("created", null)
}
</script>

<style scoped>
.card {
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--card);
}
.card-h {
  padding: 14px 16px;
  border-bottom: 1px solid var(--line);
}
.card-t {
  font-size: 14px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}
.card-s {
  font-size: 12px;
  color: var(--ink-3);
}
.card-b {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-2);
  max-width: 240px;
}
select {
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink);
  font-family: var(--font);
  font-size: 13px;
}
.acts {
  display: flex;
  gap: 8px;
}
.tips {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
</style>
