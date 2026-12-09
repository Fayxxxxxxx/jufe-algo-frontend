<template>
  <AppTable
    :columns="columns"
    :rows="tableRows"
    :loading="loading"
    :error="error"
    :row-key="(row) => String(row.user_id ?? '')"
    empty-title="还没有成员"
    empty-description="通过入队申请后，成员会出现在这里"
    @retry="$emit('retry')"
  >
    <template #cell-member="{ row }">
      <div class="member-cell">
        <LongText :text="String(row.name ?? '') || String(row.username ?? '')" />
        <span class="muted">@{{ row.username }}</span>
      </div>
    </template>
    <template #cell-role="{ row }">
      <span class="st" :class="row.role === 'LEADER' ? 'ok' : 'none'">
        {{ teamRoleLabel(row.role) }}
      </span>
    </template>
    <template #cell-joined="{ row }">
      <span class="muted">{{ formatTeamDate(String(row.joined_at ?? "")) }}</span>
    </template>
    <template #cell-actions="{ row }">
      <div class="acts">
        <AppButton
          v-if="canMessageMember(row)"
          size="sm"
          variant="ghost"
          data-testid="message-member"
          @click="$emit('message', asMember(row))"
        >
          发私信
        </AppButton>
        <template v-if="canGovern">
          <span v-if="row.role === 'LEADER'" class="muted">组长不可移出</span>
          <template v-else>
            <AppButton
              v-if="allowTransfer"
              size="sm"
              variant="ghost"
              data-testid="transfer-member"
              @click="$emit('transfer', asMember(row))"
            >
              转让队长
            </AppButton>
            <AppButton
              size="sm"
              variant="ghost"
              data-testid="kick-member"
              @click="$emit('kick', asMember(row))"
            >
              移出
            </AppButton>
          </template>
        </template>
      </div>
    </template>
  </AppTable>
</template>

<script setup lang="ts">
/**
 * 团队成员表（W4-11）：只展示契约字段 username/name/role/joined_at，
 * **不展示学号与邮箱**（08 §0.1；契约本身也不返回）。
 * 组长的行不提供「移出」（后端同样 409，需先转让或解散）。
 * 「发私信」对除自己以外的成员都出现（含组长）；教师视角由页面关闭 canMessage。
 */
import { computed } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import { formatTeamDate, teamRoleLabel } from "../format"
import type { TeamMember } from "../api"

const props = withDefaults(
  defineProps<{
    rows: TeamMember[]
    loading?: boolean
    error?: string
    canGovern?: boolean
    allowTransfer?: boolean
    /** 当前查看者能否发起私信（教师只读时页面传 false） */
    canMessage?: boolean
    /** 当前登录用户 id，用于隐藏自己那一行的私信入口 */
    currentUserId?: string
  }>(),
  {
    loading: false,
    error: "",
    canGovern: false,
    allowTransfer: true,
    canMessage: false,
    currentUserId: "",
  },
)

defineEmits<{
  retry: []
  kick: [member: TeamMember]
  transfer: [member: TeamMember]
  message: [member: TeamMember]
}>()

const columns = computed<TableColumn[]>(() => {
  const base: TableColumn[] = [
    { key: "member", title: "成员" },
    { key: "role", title: "队内角色", width: "96px" },
    { key: "joined", title: "加入时间", width: "120px" },
  ]
  if (props.canGovern || props.canMessage) {
    const width = props.canGovern ? "220px" : "96px"
    base.push({ key: "actions", title: "操作", align: "right", width })
  }
  return base
})

const tableRows = computed(() => props.rows as unknown as Record<string, unknown>[])
const asMember = (row: Record<string, unknown>): TeamMember => row as unknown as TeamMember
/** 只给普通成员行、且不是自己 */
const canMessageMember = (row: Record<string, unknown>): boolean =>
  props.canMessage &&
  (row.role === "MEMBER" || row.role === "LEADER") &&
  String(row.user_id ?? "") !== props.currentUserId
</script>

<style scoped>
.member-cell {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}
.acts {
  display: flex;
  justify-content: flex-end;
  gap: 4px;
}
</style>
