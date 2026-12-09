<template>
  <section class="page">
    <p class="notice" data-testid="admin-culture-note">
      后台入口：与 <RouterLink class="link" to="/culture/review">/culture/review</RouterLink>
      使用同一个审核组件（附录 J A08「复用 P26」）。通过即发布；驳回必须填写理由。
    </p>
    <CultureReviewPage />
  </section>
</template>

<script setup lang="ts">
/**
 * 文化审核（后台 A08）：复用 P26 的审核页组件（附录 J §1.4 明确要求）。
 * 不在后台重写一套队列/审批逻辑，避免两套口径漂移。
 */
import { RouterLink } from "vue-router"
import CultureReviewPage from "@/pages/culture/CultureReviewPage.vue"
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.notice {
  margin: 0;
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink-2);
  font-size: 12px;
  line-height: 18px;
  overflow-wrap: anywhere;
}
.link {
  color: var(--accent);
}
</style>
