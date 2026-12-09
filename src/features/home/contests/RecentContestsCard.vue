<template>
  <section class="card" data-testid="home-contests">
    <div class="card-h">
      <div class="card-t">近期比赛</div>
      <div class="card-s">最近 3 场</div>
    </div>
    <div class="card-b">
      <ErrorState v-if="errorText" title="比赛记录加载失败" :message="errorText" @retry="load" />

      <LoadingState v-else-if="loading" title="正在读取比赛记录" subtitle="" :height="72" />

      <EmptyState
        v-else-if="isEmpty"
        title="还没有比赛记录"
        description="参加一次比赛后，这里会显示最近的比赛"
        icon="trophy"
      >
        <AppButton
          variant="primary"
          size="sm"
          data-testid="home-contests-calendar"
          @click="goCalendar"
        >
          查看赛历
        </AppButton>
      </EmptyState>

      <div v-else class="rows" data-testid="home-contests-list">
        <RouterLink
          v-for="item in items"
          :key="item.id"
          class="row contest"
          :to="'/contests/' + item.id"
          data-testid="home-contest-row"
        >
          <span
            class="pdot"
            :style="{ background: platformColorVarOf(item.platform) }"
            aria-hidden="true"
          />
          <div class="grow">
            <div class="r1" :title="item.name">{{ item.name }}</div>
            <div class="r2">
              <span>{{ platformLabelOf(item.platform) }}</span>
              <span class="num">{{ formatContestRelativeTime(item.start_at) }}</span>
            </div>
          </div>
          <span class="st" :class="contestPhaseTone(item.phase)">{{
            contestPhaseText(item.phase)
          }}</span>
        </RouterLink>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 首页「近期比赛」卡：本人参赛记录最多 3 场，空态给「查看赛历」。
 * 后端按 start_at 倒序返回，前端不重排；阶段文案复用 contest 域常量。
 */
import { onMounted } from "vue"
import { RouterLink, useRouter } from "vue-router"
import { contestPhaseText, contestPhaseTone } from "@/features/contest"
import { formatContestRelativeTime } from "@/shared/utils/datetime"
import { platformColorVarOf, platformLabelOf } from "@/shared/utils/platform"
import AppButton from "@/shared/ui/AppButton.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import { useRecentContests } from "./useRecentContests"

const router = useRouter()
const { items, loading, errorText, isEmpty, load } = useRecentContests()

const goCalendar = (): void => {
  void router.push("/contest-calendar")
}

onMounted(() => {
  void load()
})
</script>

<style scoped>
.contest {
  text-decoration: none;
  color: inherit;
}
</style>
