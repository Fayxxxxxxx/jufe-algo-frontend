<template>
  <section class="page">
    <NoPermission v-if="forbidden" description="当前账号无权查看这场比赛。" />

    <template v-else>
      <header class="page-h">
        <div>
          <h1 class="h1">比赛站内榜</h1>
          <p class="sub">
            站内聚合：每题 AC 人数 + 个人 AC + 站内排名；官方名次由平台提供，缺失时显示「—」。
          </p>
        </div>
        <AppButton size="sm" :disabled="loading" data-testid="matrix-refresh" @click="load"
          >刷新</AppButton
        >
      </header>

      <ErrorState v-if="errorText" title="站内榜加载失败" :message="errorText" @retry="load" />

      <div v-else class="card">
        <div class="card-b">
          <LoadingState v-if="loading" title="正在读取站内榜" subtitle="" :height="120" />
          <EmptyState
            v-else-if="!matrix"
            title="还没有站内榜数据"
            description="这场比赛可能还没有本站用户提交"
            icon="inbox"
          />
          <ContestMatrixTable v-else :matrix="matrix" />
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
/**
 * 比赛站内榜（W3e-05，P21 /contests/:id）。
 *
 * 契约要点：official_rank_available=false 时 official_rank 为 **null**；
 * 本页经 ContestMatrixTable 统一渲染成「—」，绝不 fallback 成 0。
 */
import { computed, onMounted, ref } from "vue"
import { useRoute } from "vue-router"
import { ContestMatrixTable, fetchContestMatrix, type ContestMatrix } from "@/features/contest"
import AppButton from "@/shared/ui/AppButton.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import { problemMessage } from "@/shared/api/problem"

const route = useRoute()
const contestId = computed(() => String(route.params.id ?? ""))
const matrix = ref<ContestMatrix | null>(null)
const loading = ref(true)
const errorText = ref("")
const forbidden = ref(false)

const load = async (): Promise<void> => {
  if (!contestId.value) {
    loading.value = false
    errorText.value = "缺少比赛 ID"
    return
  }
  loading.value = true
  errorText.value = ""
  const result = await fetchContestMatrix(contestId.value)
  loading.value = false
  if (result.problem) {
    if (result.problem.status === 403) forbidden.value = true
    errorText.value = problemMessage(result.problem)
    return
  }
  matrix.value = result.data
}

onMounted(load)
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
</style>
