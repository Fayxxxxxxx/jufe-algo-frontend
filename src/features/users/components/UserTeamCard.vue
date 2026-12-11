<template>
  <section class="card" data-testid="user-team-card">
    <div class="card-h">
      <div class="card-t">团队归属</div>
      <div class="card-s">队名、角色与加入时间（只读）</div>
    </div>
    <div class="card-b">
      <LoadingState v-if="loading" title="正在读取团队归属" :height="60" />
      <ErrorState
        v-else-if="errorText"
        title="团队归属加载失败"
        :message="errorText"
        @retry="reload"
      />
      <p v-else-if="!team" class="muted" data-testid="user-team-empty">暂无团队</p>
      <dl v-else class="kv">
        <div class="row">
          <dt>团队</dt>
          <dd>
            <RouterLink :to="'/teams/' + team.id" data-testid="user-team-link">
              {{ team.name }}
            </RouterLink>
          </dd>
        </div>
        <div class="row">
          <dt>角色</dt>
          <dd>{{ userTeamRoleLabel(team.role) }}</dd>
        </div>
        <div class="row">
          <dt>加入时间</dt>
          <dd>{{ formatMonthDayTime(team.joined_at) }}</dd>
        </div>
      </dl>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 资料页团队归属卡：真实 GET /api/users/{id}/team。
 *
 * - 有队：队名链接 /teams/{id} + 组长/成员 + 加入时间；
 * - 无队：暂无团队（team:null 是正常空态，不是错误）；
 * - 错误：卡片内 ErrorState + 重试（404 也按错误，避免把已删用户伪装成“暂无团队”）。
 */
import { onMounted, ref, watch } from "vue"
import { RouterLink } from "vue-router"
import { useUserTeam } from "../useUserTeam"
import { userTeamRoleLabel } from "../format"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"

const props = defineProps<{ userId: string }>()
const { team, loading, errorText, load } = useUserTeam()

const reload = (): void => {
  void load(props.userId)
}

watch(
  () => props.userId,
  (id) => {
    void load(id)
  },
)

onMounted(reload)
</script>

<style scoped>
.card {
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--card);
}
.card-h {
  padding: 14px 16px;
  border-bottom: 1px solid var(--line);
}
.card-t {
  font-size: 14px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}
.card-s {
  font-size: 12px;
  color: var(--ink-3);
}
.card-b {
  padding: 16px;
}
.kv {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 8px 16px;
  font-size: 13px;
}
.row {
  display: flex;
  gap: 8px;
}
.row dt {
  color: var(--ink-3);
  min-width: 56px;
}
.row dd {
  margin: 0;
  color: var(--ink);
  min-width: 0;
  overflow-wrap: anywhere;
}
.kv a {
  color: var(--accent);
}
.muted {
  margin: 0;
  font-size: 13px;
  color: var(--ink-3);
}
</style>
