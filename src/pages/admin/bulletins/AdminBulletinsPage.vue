<template>
  <section class="page">
    <p class="notice" data-testid="admin-bulletins-note">
      后台公告管理复用 P28 公告列表（发布 / 编辑 / 删除入口都在列表行内）；公告详情页对全员可见。
    </p>
    <BulletinListPage />
  </section>
</template>

<script setup lang="ts">
/**
 * 公告管理（后台 A10）：复用 P28 的公告列表页（列表行已内置 staff 的新建/编辑/删除）。
 * 契约没有「后台专属」公告接口，A10 的差异只在入口位置与权限守卫。
 */
import BulletinListPage from "@/pages/content/bulletins/BulletinListPage.vue"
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
</style>
