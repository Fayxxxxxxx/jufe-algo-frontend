<template>
  <section class="page">
    <PageHeader :crumbs="crumbs" />

    <HomeOnboarding />

    <div class="home-cards" data-testid="home-cards">
      <component :is="card.component" v-for="card in cards" :key="card.key" />
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 首页（P04）：四张可编排卡片 + 新手引导。
 *
 * 卡片顺序只在 cards 数组维护：仪表盘 → 公告 → 我的提交 → 平台最近比赛；
 * 以后调整顺序 = 挪一行。页面不发请求：每张卡在自己的 feature 目录取数并渲染五态。
 */
import type { Component } from "vue"
import {
  AnnouncementsCard,
  DashboardCard,
  HomeOnboarding,
  RecentContestsCard,
  RecentSubmissionsCard,
} from "@/features/home"
import PageHeader from "@/shared/ui/PageHeader.vue"

interface HomeCard {
  key: string
  component: Component
}

const crumbs = [{ label: "主页" }]

const cards: HomeCard[] = [
  { key: "dashboard", component: DashboardCard },
  { key: "announcements", component: AnnouncementsCard },
  { key: "submissions", component: RecentSubmissionsCard },
  { key: "contests", component: RecentContestsCard },
]
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 1200px;
}
.home-cards {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  align-items: start;
}
@media (max-width: 860px) {
  .home-cards {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
