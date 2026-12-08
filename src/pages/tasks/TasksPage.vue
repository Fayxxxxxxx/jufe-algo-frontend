<template>
  <section class="page">
    <NoPermission
      v-if="forbidden"
      description="当前账号无法查看任务列表（学生只能看到布置给自己的任务）。"
    />

    <template v-else>
      <header class="page-h">
        <div>
          <h2>任务</h2>
          <p class="sub">
            进行中/已归档 · 对象筛选 · 仅展示你有权查看的任务。
            <span class="sync" data-testid="task-sync-at">
              数据同步至
              {{ dataSyncedAt ? formatTaskDateTime(dataSyncedAt) : "——（暂无成功同步）" }}
            </span>
          </p>
        </div>
        <div class="acts">
          <AppButton size="sm" :disabled="loading" data-testid="task-refresh" @click="refresh">
            刷新
          </AppButton>
          <AppButton
            size="sm"
            variant="primary"
            data-testid="task-new"
            @click="router.push('/tasks/new')"
          >
            新建任务
          </AppButton>
        </div>
      </header>

      <div class="card">
        <div class="card-b toolbar">
          <div class="seg-tabs" role="tablist" aria-label="任务状态">
            <button
              class="t"
              :class="{ on: status === 'ACTIVE' }"
              type="button"
              role="tab"
              :aria-selected="status === 'ACTIVE'"
              data-testid="tab-active"
              @click="setStatus('ACTIVE')"
            >
              进行中
            </button>
            <button
              class="t"
              :class="{ on: status === 'ARCHIVED' }"
              type="button"
              role="tab"
              :aria-selected="status === 'ARCHIVED'"
              data-testid="tab-archived"
              @click="setStatus('ARCHIVED')"
            >
              已归档
            </button>
          </div>

          <label class="fld">
            <span>对象筛选</span>
            <select
              :value="scope"
              data-testid="task-scope"
              @change="setScope(($event.target as HTMLSelectElement).value)"
            >
              <option
                v-for="option in TASK_SCOPE_OPTIONS"
                :key="option.value"
                :value="option.value"
              >
                {{ option.label }}
              </option>
            </select>
          </label>

          <span v-if="scopeHint" class="scope-hint" data-testid="task-scope-hint">{{
            scopeHint
          }}</span>
        </div>
      </div>

      <div class="card">
        <div class="card-b">
          <TaskTable
            :rows="rows"
            :loading="loading"
            :error-text="errorText"
            :empty-title="emptyTitle"
            :empty-description="emptyDescription"
            @refresh="refresh"
            @view="goDetail"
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
    </template>
  </section>
</template>

<script setup lang="ts">
/**
 * 任务列表（P17 / 08 §2.11-8）。
 *
 * tabs 进行中/已归档；按对象筛选（全部/我创建的/我班/我队/个人）。
 * 「数据同步至 xx」只格式化后端 data_synced_at，不在前端二次计算。
 * 五态：LoadingState/ErrorState/EmptyState 由 AppTable 内嵌，403 走 NoPermission。
 */
import { computed, onMounted } from "vue"
import { useRouter } from "vue-router"
import AppButton from "@/shared/ui/AppButton.vue"
import CursorPager from "@/shared/ui/CursorPager.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import {
  TASK_SCOPE_OPTIONS,
  TaskTable,
  emitTaskBadgeUpdated,
  formatTaskDateTime,
  useTasks,
  type Task,
  type TaskScope,
  type TaskStatusFilter,
} from "@/features/task"

const router = useRouter()
const {
  status,
  scope,
  rows,
  dataSyncedAt,
  loading,
  errorText,
  forbidden,
  scopeHint,
  hasNext,
  hasPrev,
  depth,
  load,
  refresh,
  applyStatus,
  applyScope,
  goNext,
  goPrev,
} = useTasks()

const emptyTitle = computed(() =>
  status.value === "ARCHIVED" ? "还没有已归档任务" : "还没有进行中的任务",
)
const emptyDescription = computed(() =>
  status.value === "ARCHIVED"
    ? "任务归档后会出现在这里；归档任务只读归档快照。"
    : "新建任务后，或别人给你布置任务后，会出现在这里。",
)

const setStatus = (next: string): void => {
  void applyStatus(next as TaskStatusFilter)
}

const setScope = (next: string): void => {
  void applyScope(next as TaskScope)
}

const goDetail = (task: Task): void => {
  void router.push("/tasks/" + task.id)
}

onMounted(() => {
  void load()
  emitTaskBadgeUpdated()
})
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.page-h {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.page-h h2 {
  margin: 0 0 4px;
  font-size: 18px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}
.sub {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
.sync {
  margin-left: 8px;
  font-variant-numeric: tabular-nums;
}
.acts {
  display: flex;
  gap: 8px;
}
.card {
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--card);
}
.card-b {
  padding: 16px;
}
.toolbar {
  display: flex;
  align-items: flex-end;
  gap: 16px;
  flex-wrap: wrap;
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 4px;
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
.scope-hint {
  font-size: 12px;
  color: var(--warn);
  padding-bottom: 8px;
}
</style>
