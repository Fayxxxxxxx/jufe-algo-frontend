<template>
  <div class="targets">
    <div class="hint-row">
      <span class="selected-count">已选 {{ modelValue.length }} 个对象</span>
      <span class="tips">上限 {{ TASK_TARGET_LIMIT }} 个（班级/团队/个人可混选）</span>
    </div>

    <div v-if="accessError" class="err">{{ accessError }}</div>

    <section class="group">
      <div class="group-title">个人</div>
      <label v-if="selfTarget" class="opt">
        <input
          type="checkbox"
          :checked="isSelected('USER', selfTarget.target_id)"
          data-testid="target-self"
          @change="toggle(selfTarget)"
        />
        <span class="opt-name">给自己（{{ selfTarget.name }}）</span>
      </label>
      <p v-else class="tips">登录后可给自己布置任务。</p>
    </section>

    <section v-if="canCreateClass" class="group">
      <div class="group-title">班级</div>
      <p v-if="loadingClasses" class="tips">正在加载班级…</p>
      <p v-else-if="classesError" class="err">{{ classesError }}</p>
      <p v-else-if="!classes.length" class="tips">
        没有可布置的班级（需先由管理员建班/导入名单）。
      </p>
      <div v-else class="opt-list">
        <label v-for="klass in classes" :key="klass.id" class="opt">
          <input
            type="checkbox"
            :checked="isSelected('CLASS', klass.id)"
            :data-testid="'target-class-' + klass.id"
            @change="toggle({ type: 'CLASS', target_id: klass.id, name: klass.name })"
          />
          <span class="opt-name">{{ klass.name }}</span>
          <span class="opt-meta">{{ classTypeText(klass.type) }}</span>
        </label>
      </div>
    </section>

    <section v-if="canCreateTeam || teams.length || teamHint" class="group">
      <div class="group-title">团队</div>
      <p v-if="loadingTeams" class="tips">正在加载团队…</p>
      <p v-else-if="teamsError" class="err">{{ teamsError }}</p>
      <p v-else-if="!teams.length" class="tips">{{ teamHint || "没有可布置的团队。" }}</p>
      <div v-else class="opt-list">
        <label v-for="team in teams" :key="team.id" class="opt">
          <input
            type="checkbox"
            :checked="isSelected('TEAM', team.id)"
            :data-testid="'target-team-' + team.id"
            @change="toggle({ type: 'TEAM', target_id: team.id, name: team.name })"
          />
          <span class="opt-name">{{ team.name }}</span>
          <span class="opt-meta">{{ team.member_count }} 人</span>
        </label>
      </div>
    </section>

    <div v-if="modelValue.length" class="chips">
      <span
        v-for="target in modelValue"
        :key="target.type + ':' + target.target_id"
        class="chip"
        :data-testid="'selected-target'"
      >
        {{ typeText(target.type) }}·{{ target.name || target.target_id }}
        <button type="button" class="chip-x" aria-label="移除" @click="toggle(target)">×</button>
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 布置对象选择器（P19）：个人 / 班级 / 团队混选，选中项以 chips 回显。
 * 选中项保留 name（编辑已存在任务时，选项列表可能不含历史对象，仍可展示与移除）。
 */
import type { TaskClass, TaskTarget, TaskTargetType, TaskTeam } from "../api"
import { TASK_TARGET_LIMIT, TASK_TARGET_TYPE_TEXT } from "../constants"
import { classTypeText } from "@/shared/utils/adminLabels"

const props = withDefaults(
  defineProps<{
    modelValue: TaskTarget[]
    selfTarget: TaskTarget | null
    classes?: TaskClass[]
    teams?: TaskTeam[]
    loadingClasses?: boolean
    loadingTeams?: boolean
    classesError?: string
    teamsError?: string
    canCreateClass?: boolean
    canCreateTeam?: boolean
    teamHint?: string
    accessError?: string
  }>(),
  {
    classes: () => [],
    teams: () => [],
    loadingClasses: false,
    loadingTeams: false,
    classesError: "",
    teamsError: "",
    canCreateClass: false,
    canCreateTeam: false,
    teamHint: "",
    accessError: "",
  },
)

const emit = defineEmits<{ "update:modelValue": [targets: TaskTarget[]] }>()

const typeText = (type: TaskTargetType): string => TASK_TARGET_TYPE_TEXT[type] ?? type

const keyOf = (type: TaskTargetType, id: string): string => type + ":" + id

const isSelected = (type: TaskTargetType, id: string): boolean =>
  props.modelValue.some((target) => keyOf(target.type, target.target_id) === keyOf(type, id))

const toggle = (target: TaskTarget): void => {
  const key = keyOf(target.type, target.target_id)
  const exists = props.modelValue.some((entry) => keyOf(entry.type, entry.target_id) === key)
  if (exists) {
    emit(
      "update:modelValue",
      props.modelValue.filter((entry) => keyOf(entry.type, entry.target_id) !== key),
    )
    return
  }
  if (props.modelValue.length >= TASK_TARGET_LIMIT) return
  emit("update:modelValue", [...props.modelValue, target])
}
</script>

<style scoped>
.targets {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.hint-row {
  display: flex;
  align-items: baseline;
  gap: 12px;
  flex-wrap: wrap;
}
.selected-count {
  font-size: 12px;
  font-weight: var(--fw-medium);
  color: var(--ink-2);
  font-variant-numeric: tabular-nums;
}
.group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.group-title {
  font-size: 12px;
  font-weight: var(--fw-medium);
  color: var(--ink-3);
}
.opt-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 6px 12px;
}
.opt {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 32px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  font-size: 13px;
  color: var(--ink-2);
  cursor: pointer;
  min-width: 0;
}
.opt input {
  flex: none;
}
.opt-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.opt-meta {
  margin-left: auto;
  flex: none;
  font-size: 11px;
  color: var(--ink-3);
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 24px;
  padding: 0 8px;
  border-radius: var(--r-pill);
  background: var(--card-2);
  color: var(--ink-2);
  font-size: 12px;
  max-width: 100%;
}
.chip-x {
  border: 0;
  background: transparent;
  color: var(--ink-3);
  cursor: pointer;
  font-size: 14px;
  line-height: 1;
  padding: 0 2px;
}
.chip-x:hover {
  color: var(--bad);
}
.tips {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
.err {
  margin: 0;
  font-size: 12px;
  color: var(--bad);
}
</style>
