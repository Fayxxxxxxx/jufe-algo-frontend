<template>
  <section class="page">
    <NoPermission v-if="forbidden" description="当前账号无法查看团队列表。" />

    <template v-else>
      <header class="page-h">
        <div>
          <h1 class="h1">团队</h1>
          <p class="sub">一人一队 · 含队长最多 10 人 · 申请制入队（无邀请码）</p>
        </div>
        <div class="acts">
          <AppButton
            v-if="canCreate"
            size="sm"
            variant="primary"
            data-testid="create-team"
            @click="createOpen = true"
          >
            创建团队
          </AppButton>
          <AppButton size="sm" :disabled="loading" data-testid="refresh-teams" @click="refresh">
            刷新
          </AppButton>
        </div>
      </header>

      <p v-if="teacher" class="notice">教师账号只读：可以浏览团队与统计，不能建队或申请入队。</p>
      <p v-else-if="myTeam" class="notice">
        你已加入「{{ myTeam.name }}」。一人一队，不能重复建队或申请其他团队。
      </p>

      <div class="card">
        <div class="card-h">
          <div class="card-t">全部团队</div>
          <div class="card-s">按创建时间倒序 · 你的团队已置顶</div>
          <div class="r">
            <input
              v-model="keyword"
              class="search"
              data-testid="team-keyword"
              maxlength="32"
              placeholder="搜索队名"
              @keyup.enter="search"
            />
            <AppButton size="sm" :disabled="loading" data-testid="search-teams" @click="search">
              搜索
            </AppButton>
            <AppButton
              v-if="appliedKeyword"
              size="sm"
              variant="ghost"
              data-testid="clear-search"
              @click="clearSearch"
            >
              清除
            </AppButton>
          </div>
        </div>
        <div class="card-b">
          <TeamTable
            :rows="sortedRows"
            :loading="loading"
            :error="errorText"
            :pending-by-team="pendingByTeam"
            :can-apply="canApply"
            @refresh="refresh"
            @view="viewTeam"
            @apply="openApply"
            @withdraw="openWithdraw"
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

    <TeamFormDialog
      :open="createOpen"
      :team="null"
      :submit-handler="submitCreate"
      @close="createOpen = false"
      @saved="createOpen = false"
    />
    <TeamApplyDialog
      :open="applyTarget !== null"
      :team="applyTarget"
      :submit-handler="submitApply"
      @close="applyTarget = null"
      @done="applyTarget = null"
    />
    <ConfirmDialog
      :open="withdrawTarget !== null"
      title="撤回入队申请"
      :message="withdrawMessage"
      confirm-text="撤回申请"
      danger
      :busy="withdrawing"
      @confirm="confirmWithdraw"
      @cancel="withdrawTarget = null"
    />
  </section>
</template>

<script setup lang="ts">
/**
 * 团队列表页（W4-11 / /teams；08 §2.12）。
 *
 * - keyword 搜索（后端大小写不敏感模糊匹配）+ 游标分页；
 * - 我的团队置顶 + me-tag 高亮；有团队时隐藏建队入口（一人一队）；
 * - 教师只读：不显示建队/申请入口；申请/撤回错误按 code 映射成中文（一人一队/满员/重复申请）。
 */
import { computed, onMounted, ref } from "vue"
import { useRouter } from "vue-router"
import AppButton from "@/shared/ui/AppButton.vue"
import ConfirmDialog from "@/shared/ui/ConfirmDialog.vue"
import CursorPager from "@/shared/ui/CursorPager.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import { useAuthStore } from "@/shared/stores/auth"
import { toast } from "@/shared/utils/toast"
import {
  TeamApplyDialog,
  TeamFormDialog,
  TeamTable,
  canApplyToTeam,
  canCreateTeam,
  isTeacherReadOnly,
  useTeamList,
  type Team,
  type TeamPatchRequest,
} from "@/features/team"

const router = useRouter()
const auth = useAuthStore()

const {
  keyword,
  appliedKeyword,
  sortedRows,
  loading,
  errorText,
  forbidden,
  myTeam,
  pendingByTeam,
  hasNext,
  hasPrev,
  depth,
  refresh,
  search,
  clearSearch,
  goNext,
  goPrev,
  create,
  apply,
  withdraw,
} = useTeamList()

const role = computed(() => auth.role)
const teacher = computed(() => isTeacherReadOnly(role.value))
const canApply = computed(() => canApplyToTeam(role.value))
const canCreate = computed(() => canCreateTeam(role.value) && myTeam.value === null)

const createOpen = ref(false)
const applyTarget = ref<Team | null>(null)
const withdrawTarget = ref<Team | null>(null)
const withdrawing = ref(false)

const withdrawMessage = computed(() =>
  withdrawTarget.value
    ? '确认撤回对「' + withdrawTarget.value.name + '」的入队申请？撤回后可以重新申请。'
    : "",
)

const viewTeam = (team: Team): void => {
  void router.push("/teams/" + team.id)
}

const openApply = (team: Team): void => {
  applyTarget.value = team
}

const openWithdraw = (team: Team): void => {
  withdrawTarget.value = team
}

const submitCreate = async (body: TeamPatchRequest): Promise<string> => {
  const result = await create({
    name: body.name ?? "",
    ...(body.intro ? { intro: body.intro } : {}),
  })
  if (result.error) return result.error
  createOpen.value = false
  toast.success("团队已创建")
  if (result.team) void router.push("/teams/" + result.team.id)
  return ""
}

const submitApply = async (reason: string): Promise<string> => {
  if (!applyTarget.value) return "请选择要申请的团队"
  const result = await apply(applyTarget.value.id, reason)
  if (result.error) return result.error
  applyTarget.value = null
  toast.success("申请已提交，等待组长审批")
  return ""
}

const confirmWithdraw = async (): Promise<void> => {
  if (!withdrawTarget.value || withdrawing.value) return
  withdrawing.value = true
  const result = await withdraw(withdrawTarget.value.id)
  withdrawing.value = false
  if (result.error) {
    toast.error(result.error)
    return
  }
  withdrawTarget.value = null
  toast.success("已撤回申请")
}

onMounted(() => {
  void refresh()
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
.acts {
  display: flex;
  gap: 8px;
}
.notice {
  margin: 0;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card-2);
  color: var(--ink-2);
  font-size: 12px;
  line-height: 1.7;
}
.search {
  height: 32px;
  width: 180px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink);
  font-family: var(--font);
  font-size: 12px;
}
@media (max-width: 640px) {
  .search {
    width: 120px;
  }
}
</style>
