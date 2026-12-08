<template>
  <section class="auth-wrap">
    <div class="card">
      <div class="card-h">
        <div class="card-t">注册</div>
        <div class="card-s">学生认领名单账号 · 教师使用邀请码</div>
      </div>
      <div class="card-b">
        <div class="tabs" role="tablist" aria-label="注册方式">
          <AppButton
            :variant="mode === 'claim' ? 'primary' : 'default'"
            size="sm"
            role="tab"
            :aria-selected="mode === 'claim'"
            @click="mode = 'claim'"
            >学生认领</AppButton
          >
          <AppButton
            :variant="mode === 'teacher' ? 'primary' : 'default'"
            size="sm"
            role="tab"
            :aria-selected="mode === 'teacher'"
            @click="mode = 'teacher'"
            >教师邀请码</AppButton
          >
        </div>

        <ClaimForm v-if="mode === 'claim'" />
        <TeacherRegisterForm v-else />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 注册页（W2-16）：学生认领 / 教师邀请码 两个 Tab。
 * 逻辑都在各自表单组件（features/auth）里，页面只做编排。
 */
import { ref } from "vue"
import { ClaimForm, TeacherRegisterForm } from "@/features/auth"
import AppButton from "@/shared/ui/AppButton.vue"

const mode = ref<"claim" | "teacher">("claim")
</script>

<style scoped>
.auth-wrap {
  max-width: 520px;
  margin: 40px auto;
}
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
  font-size: 16px;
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
  gap: 14px;
}
.tabs {
  display: flex;
  gap: 8px;
}
</style>
