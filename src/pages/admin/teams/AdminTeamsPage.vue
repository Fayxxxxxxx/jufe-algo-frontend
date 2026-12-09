<template>
  <section class="page">
    <NoPermission v-if="!allowed || forbidden" description="仅管理员可进入团队治理。" />

    <template v-else>
      <header class="page-h">
        <div>
          <h1 class="h1">团队治理</h1>
          <p class="sub">全部团队 · 强制解散 · 查看成员并移出（不能移出组长）</p>
        </div>
        <AppButton size="sm" :disabled="loading" data-testid="refresh-admin-teams" @click="refresh">
          刷新
        </AppButton>
      </header>

      <div class="card">
        <div class="card-b filters">
          <label class="fld">
            <span>状态</span>
            <select
              :value="status"
              data-testid="admin-status"
              @change="changeStatus(($event.target as HTMLSelectElement).value)"
            >
              <option value="ACTIVE">在用</option>
              <option value="DISBANDED">已解散</option>
            </select>
          </label>
          <label class="fld grow">
            <span>队名搜索</span>
            <input
              v-model="keyword"
              data-testid="admin-keyword"
              maxlength="32"
              placeholder="按队名模糊搜索"
              @keyup.enter="search"
            />
          </label>
          <div class="acts">
            <AppButton size="sm" :disabled="loading" data-testid="admin-search" @click="search">
              搜索
            </AppButton>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-h">
          <div class="card-t">团队列表</div>
          <div class="card-s">教师不可进后台；写操作后端二次校验</div>
        </div>
        <div class="card-b">
          <AppTable
            :columns="columns"
            :rows="tableRows"
            :loading="loading"
            :error="errorText"
            :row-key="(row) => String(row.id ?? '')"
            empty-title="没有团队"
            empty-description="换个状态或关键词试试"
            @retry="refresh"
          >
            <template #cell-name="{ row }">
              <LongText :text="String(row.name ?? '')" />
            </template>
            <template #cell-leader="{ row }">
              <LongText :text="leaderNameOf(row)" />
            </template>
            <template #cell-members="{ row }">
              <span class="num">{{ teamMemberCountText(row.member_count) }}</span>
            </template>
            <template #cell-status="{ row }">
              <span class="st" :class="teamStatusClass(row.status)">
                {{ teamStatusLabel(row.status) }}
              </span>
            </template>
            <template #cell-created="{ row }">
              <span class="muted">{{ formatTeamDate(String(row.created_at ?? "")) }}</span>
            </template>
            <template #cell-actions="{ row }">
              <div class="acts">
                <AppButton
                  size="sm"
                  variant="ghost"
                  data-testid="admin-view-team"
                  @click="viewTeam(row)"
                >
                  详情
                </AppButton>
                <AppButton
                  size="sm"
                  variant="ghost"
                  data-testid="admin-members"
                  @click="openMembers(row)"
                >
                  成员
                </AppButton>
                <AppButton
                  v-if="row.status === 'ACTIVE'"
                  size="sm"
                  variant="danger"
                  data-testid="admin-disband"
                  @click="openDisband(row)"
                >
                  强制解散
                </AppButton>
              </div>
            </template>
          </AppTable>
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

    <TeamDisbandDialog
      :open="disbandTarget !== null"
      :team="disbandTarget"
      :submit-handler="submitDisband"
      @close="disbandTarget = null"
      @disbanded="onDisbanded"
    />
    <TeamMembersDialog
      :open="membersTarget !== null"
      :team="membersTarget"
      @close="membersTarget = null"
      @changed="refresh"
    />
  </section>
</template>

<script setup lang="ts">
/**
 * 后台团队治理页（W4-11 / /dashboard/teams；meta.requiresRole=admin，仅管理员）。
 *
 * - 按状态过滤（在用 / 已解散）+ 队名搜索 + 游标分页；
 * - 强制解散复用队名二次确认弹窗（后端 confirm_name 422 同口径）；
 * - 成员弹窗现拉成员列表，可移出普通成员；组长不可移出（后端 409，UI 不提供入口）。
 */
import { computed, onMounted, ref } from "vue"
import { useRouter } from "vue-router"
import AppButton from "@/shared/ui/AppButton.vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import CursorPager from "@/shared/ui/CursorPager.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import { useAuthStore } from "@/shared/stores/auth"
import { toast } from "@/shared/utils/toast"
import {
  TeamDisbandDialog,
  TeamMembersDialog,
  formatTeamDate,
  teamMemberCountText,
  teamStatusClass,
  teamStatusLabel,
  useAdminTeams,
  type Team,
  type TeamStatus,
} from "@/features/team"

const router = useRouter()
const auth = useAuthStore()
const allowed = computed(() => auth.isAdmin)

const {
  status,
  keyword,
  rows,
  loading,
  errorText,
  forbidden,
  hasNext,
  hasPrev,
  depth,
  refresh,
  search,
  setStatus,
  goNext,
  goPrev,
  disband,
} = useAdminTeams()

const columns: TableColumn[] = [
  { key: "name", title: "团队" },
  { key: "leader", title: "组长" },
  { key: "members", title: "成员", align: "right", width: "96px" },
  { key: "status", title: "状态", width: "88px" },
  { key: "created", title: "创建时间", width: "120px" },
  { key: "actions", title: "操作", align: "right", width: "220px" },
]

const tableRows = computed(() => rows.value as unknown as Record<string, unknown>[])
const disbandTarget = ref<Team | null>(null)
const membersTarget = ref<Team | null>(null)

const leaderNameOf = (row: Record<string, unknown>): string => {
  const leader = row.leader as { name?: string } | null | undefined
  return String(leader?.name ?? "") || "—"
}

const asTeam = (row: Record<string, unknown>): Team => row as unknown as Team

const changeStatus = (next: string): void => {
  void setStatus((next === "DISBANDED" ? "DISBANDED" : "ACTIVE") as TeamStatus)
}

const viewTeam = (row: Record<string, unknown>): void => {
  void router.push("/teams/" + asTeam(row).id)
}

const openMembers = (row: Record<string, unknown>): void => {
  membersTarget.value = asTeam(row)
}

const openDisband = (row: Record<string, unknown>): void => {
  disbandTarget.value = asTeam(row)
}

const submitDisband = async (confirmName: string): Promise<string> => {
  if (!disbandTarget.value) return "请选择团队"
  const result = await disband(disbandTarget.value.id, confirmName)
  if (result.error) return result.error
  return ""
}

const onDisbanded = (): void => {
  disbandTarget.value = null
  toast.success("团队已解散")
  void refresh()
}

onMounted(() => {
  if (allowed.value) void refresh()
})
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 1080px;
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
.filters {
  display: flex;
  align-items: flex-end;
  gap: 12px;
  flex-wrap: wrap;
  padding-top: 16px;
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-2);
  min-width: 150px;
}
.fld.grow {
  flex: 1;
  min-width: 200px;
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
.acts {
  display: flex;
  gap: 4px;
  justify-content: flex-end;
}
</style>
