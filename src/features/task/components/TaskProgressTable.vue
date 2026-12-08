<template>
  <div class="card" data-testid="task-progress">
    <div class="card-h">
      <div class="card-t">成员进度</div>
      <div v-if="progress" class="r">
        <span class="num">{{ progress.totals.done }}/{{ progress.totals.total }}</span>
        <span class="muted">· {{ formatRate(progress.totals.percent) }}</span>
        <span class="st" :class="fromSnapshot ? 'none' : 'ok'" data-testid="task-progress-source">
          {{ fromSnapshot ? "归档快照（只读）" : "实时判定" }}
        </span>
      </div>
    </div>
    <div class="card-b">
      <LoadingState v-if="loading" title="成员进度" :height="90" />
      <ErrorState
        v-else-if="errorText"
        title="进度加载失败"
        :message="errorText"
        @retry="$emit('retry')"
      />
      <template v-else-if="progress">
        <div class="table-wrap">
          <table class="progress-table">
            <thead>
              <tr>
                <th scope="col">成员</th>
                <th scope="col">班级 / 团队</th>
                <th scope="col" class="num">完成度</th>
                <th v-for="item in items" :key="item.id" scope="col" class="item-col">
                  <span class="item-head" :title="taskItemLabel(item)">{{
                    taskItemLabel(item)
                  }}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="member in progress.members" :key="member.user_id">
                <td>
                  <LongText :text="member.name || member.username" />
                </td>
                <td>
                  <LongText :text="orgText(member)" />
                </td>
                <td class="num">
                  {{ member.done }}/{{ member.total }}
                  <span class="muted">· {{ formatRate(member.percent) }}</span>
                </td>
                <td v-for="item in items" :key="item.id" class="center">
                  <label v-if="canCheck(item)" class="check">
                    <input
                      type="checkbox"
                      :checked="isDone(member.user_id, item.id)"
                      data-testid="task-check"
                      :aria-label="'确认 ' + member.name + ' 的 ' + taskItemLabel(item)"
                      @change="
                        onToggle(
                          member.user_id,
                          item.id,
                          ($event.target as HTMLInputElement).checked,
                        )
                      "
                    />
                    <span class="mark-text" :class="{ done: isDone(member.user_id, item.id) }">
                      {{ isDone(member.user_id, item.id) ? "已确认" : "未确认" }}
                    </span>
                  </label>
                  <span
                    v-else
                    class="mark"
                    :class="{ done: isDone(member.user_id, item.id) }"
                    :title="isDone(member.user_id, item.id) ? '已完成' : '未完成'"
                  >
                    {{ isDone(member.user_id, item.id) ? "✓" : "—" }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="fromSnapshot" class="note">
          该任务已归档：成员与确认状态来自归档快照，不可再人工确认或撤销。
        </p>
        <p v-else-if="canManualCheck" class="note">
          勾选/取消只对「人工题」生效；自动判定题（指定题/计题数）由服务端判定，不能手工修改。
        </p>
        <p v-else class="note">自动判定优先展示服务端结果；人工确认由助教/管理员/教师操作。</p>
      </template>
      <EmptyState v-else title="暂无成员进度" description="任务还没有可解析的成员" compact />
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 成员进度矩阵（P18）：每成员 done/total/percent + 逐题项明细。
 * MANUAL 题项在 ACTIVE + staff 时可人工确认/撤销；ARCHIVED 或快照模式只读。
 */
import { computed } from "vue"
import LongText from "@/shared/ui/states/LongText.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import type { Task, TaskItem, TaskProgress, TaskProgressMember } from "../api"
import { taskItemLabel } from "../constants"

const props = withDefaults(
  defineProps<{
    task: Task
    progress: TaskProgress | null
    loading?: boolean
    errorText?: string
    canManualCheck?: boolean
    fromSnapshot?: boolean
  }>(),
  { loading: false, errorText: "", canManualCheck: false, fromSnapshot: false },
)

const emit = defineEmits<{
  retry: []
  check: [itemId: string, userId: string, checked: boolean]
}>()

const items = computed(() => [...props.task.items].sort((left, right) => left.sort - right.sort))

const canCheck = (item: TaskItem): boolean =>
  props.canManualCheck && !props.fromSnapshot && item.type === "MANUAL"

const isDone = (userId: string, itemId: string): boolean => {
  const member = props.progress?.members.find((entry) => entry.user_id === userId)
  return member?.items.find((entry) => entry.item_id === itemId)?.done === true
}

const onToggle = (userId: string, itemId: string, checked: boolean): void => {
  emit("check", itemId, userId, checked)
}

const orgText = (member: TaskProgressMember): string => {
  const values = [member.class_name, member.team_name].filter(Boolean)
  return values.length ? values.join(" / ") : "—"
}

const formatRate = (value: unknown): string => {
  const num = Number(value)
  return Number.isFinite(num) ? num.toFixed(1) + "%" : "—"
}
</script>

<style scoped>
.table-wrap {
  width: 100%;
  overflow-x: auto;
}
.progress-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
.progress-table th,
.progress-table td {
  height: 40px;
  padding: 0 12px;
  border-bottom: 1px solid var(--line-soft);
  text-align: left;
  color: var(--ink-2);
  white-space: nowrap;
}
.progress-table th {
  font-weight: var(--fw-medium);
  color: var(--ink-3);
  border-bottom-color: var(--line);
}
.progress-table .num {
  text-align: right;
  font-variant-numeric: tabular-nums;
  font-weight: var(--fw-num);
}
.progress-table .center {
  text-align: center;
}
.item-col {
  min-width: 96px;
  max-width: 180px;
}
.item-head {
  display: inline-block;
  max-width: 160px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: bottom;
}
.muted {
  color: var(--ink-3);
  font-size: 12px;
}
.mark {
  display: inline-block;
  min-width: 20px;
  color: var(--ink-3);
}
.mark.done {
  color: var(--ok);
  font-weight: var(--fw-bold);
}
.check {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
}
.mark-text {
  font-size: 11px;
  color: var(--ink-3);
}
.mark-text.done {
  color: var(--ok);
}
.note {
  margin: 12px 0 0;
  font-size: 12px;
  color: var(--ink-3);
}
</style>
