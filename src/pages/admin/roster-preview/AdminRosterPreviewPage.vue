<template>
  <section class="page">
    <header class="page-h">
      <div>
        <h1 class="h1">名单预览</h1>
        <p class="sub">
          批次差异只读展示；确认提交是 CAS（PREVIEWED → COMMITTED），409 表示已被别人提交。
        </p>
      </div>
      <div class="acts">
        <AppButton size="sm" data-testid="roster-preview-back" @click="goList"
          >返回批次列表</AppButton
        >
        <AppButton size="sm" :disabled="loading" data-testid="roster-preview-refresh" @click="load">
          刷新
        </AppButton>
      </div>
    </header>

    <NoPermission v-if="forbidden" description="只有管理员可以查看名单批次。" />

    <ErrorState v-else-if="errorText" title="批次加载失败" :message="errorText" @retry="load" />

    <LoadingState v-else-if="loading" title="正在读取批次差异" />

    <template v-else-if="batch">
      <section class="card">
        <div class="card-h">
          <div class="card-t">批次信息</div>
          <div class="card-s">{{ batch.file_name }}</div>
        </div>
        <div class="card-b">
          <dl class="kv">
            <dt>批次 ID</dt>
            <dd class="mono">{{ batch.id }}</dd>
            <dt>类型</dt>
            <dd>{{ batch.kind === "ELECTIVE" ? "选班班" : "行政班" }}</dd>
            <dt>状态</dt>
            <dd>
              <span class="st none">{{ batch.status }}</span>
            </dd>
            <dt>总行数</dt>
            <dd class="num">{{ batch.total_rows }}</dd>
            <dt>新增 / 变更</dt>
            <dd class="num">{{ batch.added_rows }} / {{ batch.updated_rows }}</dd>
            <dt>上传时间</dt>
            <dd class="num">{{ formatMonthDayTime(batch.created_at) }}</dd>
          </dl>
        </div>
      </section>

      <RosterDiffPanel
        :batch="batch"
        :committing="committing"
        @commit="commitBatch"
        @discard="goList"
      />
    </template>
  </section>
</template>

<script setup lang="ts">
/**
 * 名单预览/确认（A05，/dashboard/roster/:batchId）。
 *
 * 深链到单个批次：GET /api/roster-imports/{id} → RosterDiffPanel（复用 A04 的差异表与提交按钮）；
 * 提交 PATCH status=COMMITTED（CAS），409 直接把 problem.detail 呈现，不假装成功。
 */
import { computed, onMounted, ref } from "vue"
import { useRoute, useRouter } from "vue-router"
import {
  RosterDiffPanel,
  getRosterImport,
  commitRosterImport,
  type RosterImport,
} from "@/features/admin-roster"
import { problemMessage } from "@/shared/api/problem"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import { toast } from "@/shared/utils/toast"
import AppButton from "@/shared/ui/AppButton.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"

const route = useRoute()
const router = useRouter()
const batchId = computed(() => String(route.params.batchId ?? ""))

const batch = ref<RosterImport | null>(null)
const loading = ref(true)
const errorText = ref("")
const forbidden = ref(false)
const committing = ref(false)

const load = async (): Promise<void> => {
  if (!batchId.value) {
    loading.value = false
    errorText.value = "缺少批次 ID"
    return
  }
  loading.value = true
  errorText.value = ""
  forbidden.value = false
  const result = await getRosterImport(batchId.value)
  loading.value = false
  if (result.problem) {
    batch.value = null
    if (result.problem.status === 403) {
      forbidden.value = true
      return
    }
    errorText.value = problemMessage(result.problem)
    return
  }
  batch.value = result.data
}

const commitBatch = async (target: RosterImport): Promise<void> => {
  if (committing.value) return
  committing.value = true
  const result = await commitRosterImport(target.id)
  committing.value = false
  if (result.problem) {
    toast.error(problemMessage(result.problem))
    await load()
    return
  }
  batch.value = result.data
  toast.success("名单已提交")
}

const goList = (): void => {
  void router.push("/dashboard/roster")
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
  max-width: 1100px;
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
  flex-wrap: wrap;
}
.kv {
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr);
  gap: 8px 12px;
  margin: 0;
  font-size: 13px;
}
.kv dt {
  color: var(--ink-3);
}
.kv dd {
  margin: 0;
  min-width: 0;
  color: var(--ink);
  overflow-wrap: anywhere;
}
.mono {
  font-family: var(--mono);
  font-size: 12px;
}
@media (max-width: 640px) {
  .kv {
    grid-template-columns: 80px minmax(0, 1fr);
  }
}
</style>
