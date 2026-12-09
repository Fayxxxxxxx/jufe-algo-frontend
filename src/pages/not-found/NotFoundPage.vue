<template>
  <section class="page">
    <EmptyState title="404 · 页面不存在" description="链接可能已失效，或页面不存在。" icon="search">
      <RouterLink to="/"><AppButton size="sm">回首页</AppButton></RouterLink>
    </EmptyState>
  </section>
</template>

<script setup lang="ts">
import { RouterLink } from "vue-router"
import AppButton from "@/shared/ui/AppButton.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
</script>

<style scoped>
.page {
  max-width: 720px;
  margin: 40px auto;
}
</style>
