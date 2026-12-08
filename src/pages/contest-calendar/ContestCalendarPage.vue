<template>
  <section class="page">
    <header class="page-h">
      <div>
        <h1 class="h1">比赛赛历</h1>
        <p class="sub">平台赛历（只增不删）：默认近 7 天到未来 30 天；翻页用游标。</p>
      </div>
      <AppButton size="sm" :disabled="loading" data-testid="calendar-refresh" @click="refresh"
        >刷新</AppButton
      >
    </header>

    <div class="card">
      <div class="card-b filters">
        <label class="fld">
          <span>平台</span>
          <select
            :value="query.platform ?? ''"
            data-testid="calendar-platform"
            @change="onPlatform"
          >
            <option value="">全部平台</option>
            <option value="CODEFORCES">CodeForces</option>
            <option value="ATCODER">AtCoder</option>
            <option value="NOWCODER">牛客</option>
            <option value="LUOGU">洛谷</option>
            <option value="QOJ">QOJ</option>
            <option value="LEETCODE">力扣</option>
          </select>
        </label>
        <label class="fld">
          <span>阶段</span>
          <select :value="query.phase ?? ''" data-testid="calendar-phase" @change="onPhase">
            <option value="">全部</option>
            <option value="UPCOMING">未开始</option>
            <option value="RUNNING">进行中</option>
            <option value="FINISHED">已结束</option>
          </select>
        </label>
      </div>
    </div>

    <div class="card">
      <div class="card-b">
        <ContestCalendarTable
          :rows="rows as unknown as Record<string, unknown>[]"
          :loading="loading"
          :error-text="errorText"
          @refresh="refresh"
        />
        <CursorPager
          :has-prev="hasPrev"
          :has-next="hasNext"
          :depth="depth"
          :disabled="loading"
          @prev="goPrev"
          @next="goNext"
        />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/** 平台赛历（W3e-05，P22 /contest-calendar）：区间 + 平台/phase 过滤 + keyset 游标 */
import { onMounted } from "vue"
import { ContestCalendarTable, useContestCalendar } from "@/features/contest"
import AppButton from "@/shared/ui/AppButton.vue"
import CursorPager from "@/shared/ui/CursorPager.vue"

const {
  query,
  rows,
  loading,
  errorText,
  hasNext,
  hasPrev,
  depth,
  load,
  refresh,
  applyQuery,
  goNext,
  goPrev,
} = useContestCalendar()

const onPlatform = (event: Event): void => {
  const value = (event.target as HTMLSelectElement).value
  void applyQuery({ platform: (value || undefined) as never })
}

const onPhase = (event: Event): void => {
  const value = (event.target as HTMLSelectElement).value
  void applyQuery({ phase: (value || undefined) as never })
}

onMounted(() => {
  void load()
})
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 1040px;
}
.page-h {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.h1 {
  margin: 0 0 4px;
  font-size: 20px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}
.sub {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
.card {
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--card);
}
.card-b {
  padding: 16px;
}
.filters {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 12px;
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-2);
  min-width: 150px;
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
</style>
