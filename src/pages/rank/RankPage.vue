<template>
  <section class="page">
    <header class="page-h">
      <div>
        <h1 class="h1">排行榜</h1>
        <p class="sub">按 scope/周期查看；翻页用服务端游标（不是页码偏移）。</p>
      </div>
      <div class="acts">
        <AppButton v-if="canExport" size="sm" data-testid="rank-export" @click="exportOpen = true">
          导出
        </AppButton>
        <AppButton size="sm" :disabled="loading" data-testid="rank-refresh" @click="refresh"
          >刷新</AppButton
        >
      </div>
    </header>

    <div class="card">
      <div class="card-b filters">
        <label class="fld">
          <span>范围</span>
          <select
            :value="scope"
            data-testid="rank-scope"
            @change="onScope(($event.target as HTMLSelectElement).value)"
          >
            <option value="GLOBAL">全站</option>
            <option value="CLASS">班级</option>
            <option value="TEAM">团队</option>
          </select>
        </label>

        <label v-if="scope !== 'GLOBAL'" class="fld grow">
          <span>{{ scope === "CLASS" ? "班级 ID" : "团队 ID" }}</span>
          <input
            :value="scopeId"
            data-testid="rank-scope-id"
            placeholder="粘贴班级/团队 UUID"
            @change="onScopeId(($event.target as HTMLInputElement).value)"
          />
        </label>

        <label class="fld">
          <span>周期</span>
          <select
            :value="period"
            data-testid="rank-period"
            @change="onPeriod(($event.target as HTMLSelectElement).value)"
          >
            <option value="CAREER">生涯</option>
            <option value="WEEK">本周</option>
          </select>
        </label>
      </div>
    </div>

    <!-- 游标失效是「可恢复」错误：给人话 + 明确的重试按钮 -->
    <div v-if="cursorError" class="card warn-card" data-testid="cursor-error">
      <div class="card-b">
        <p class="warn">{{ errorText }}</p>
        <AppButton size="sm" variant="primary" data-testid="cursor-retry" @click="recover">
          回到第一页重试
        </AppButton>
      </div>
    </div>

    <div class="card">
      <div class="card-b">
        <RankingTable
          :rows="rows as unknown as Record<string, unknown>[]"
          :loading="loading"
          :error-text="cursorError ? '' : errorText"
          @retry="refresh"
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

    <ExportDialog
      :open="exportOpen"
      default-target-type="CLASS"
      :default-target-id="scope === 'CLASS' ? scopeId : ''"
      @close="exportOpen = false"
    />
  </section>
</template>

<script setup lang="ts">
/**
 * 排行榜页（W3e-04，P13 /rank）。
 *
 * - 翻页只用 cursor（游标来自上一页 next 链接，原样回传）；
 * - 非法游标 400 → 「游标已失效」人话 + 「回到第一页重试」（不静默、不自动狂重试）；
 * - scope=CLASS/TEAM 需要 scope_id，缺了就只发不带 scope_id 的请求（后端 400 → 提示补 ID）。
 */
import { computed, onMounted, ref } from "vue"
import { ExportDialog } from "@/features/exports"
import { RankingTable, useRankings } from "@/features/rank"
import AppButton from "@/shared/ui/AppButton.vue"
import CursorPager from "@/shared/ui/CursorPager.vue"
import { useAuthStore } from "@/shared/stores/auth"
import type { RankingPeriod, RankingScope } from "@/features/rank"

const auth = useAuthStore()
/** 班级导出入口：助教 / 管理员 / 教师可见（教师可导出班级，无 OJ 自身数据） */
const canExport = computed(() => auth.isStaff)
const exportOpen = ref(false)

const {
  scope,
  scopeId,
  period,
  rows,
  loading,
  errorText,
  cursorError,
  hasNext,
  hasPrev,
  depth,
  load,
  refresh,
  applyFilters,
  goNext,
  goPrev,
  recover,
} = useRankings()

const onScope = (value: string): void => {
  void applyFilters({ scope: value as RankingScope, scopeId: "" })
}

const onScopeId = (value: string): void => {
  void applyFilters({ scopeId: value.trim() })
}

const onPeriod = (value: string): void => {
  void applyFilters({ period: value as RankingPeriod })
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
.acts {
  display: flex;
  gap: 8px;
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
  min-width: 140px;
}
.fld.grow {
  flex: 1;
  min-width: 240px;
}
select,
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
.warn-card {
  border-color: var(--warn);
}
.warn {
  margin: 0 0 10px;
  color: var(--warn);
  font-size: 13px;
}
</style>
