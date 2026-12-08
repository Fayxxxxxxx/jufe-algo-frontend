<template>
  <section v-if="batch" class="card">
    <div class="card-h">
      <div class="card-t">预览：{{ rosterKindText(batch.kind) }} · {{ batch.file_name }}</div>
      <div class="card-s">
        共 {{ batch.total_rows }} 行 · 新增 {{ batch.added_rows }} · 变更 {{ batch.updated_rows }} ·
        未变 {{ batch.unchanged_rows }}
      </div>
    </div>
    <div class="card-b">
      <p v-if="batch.status === 'COMMITTED'" class="ok">
        该批次已提交（{{ formatDateTime(batch.committed_at) }}）。
      </p>
      <p v-else class="warn">
        这是预览，**还没有写库**。确认无误后点「提交」。名单里没出现的同学不会被移除。
      </p>

      <AppTable
        v-if="view.rows.length"
        :columns="columns"
        :rows="rows"
        empty-title="没有需要变更的行"
      >
        <template #cell-change="{ row }">
          <span class="st" :class="changeTone(row.change)">{{ row.change }}</span>
        </template>
        <template #cell-name="{ row }">
          <LongText :text="String(row.name ?? '') || '—'" />
        </template>
        <template #cell-className="{ row }">
          <LongText :text="String(row.className ?? '') || '—'" />
        </template>
      </AppTable>
      <EmptyState
        v-else
        title="这个文件没有可展示的变更明细"
        description="可能是快照缺失（需重新上传），或所有行都是未变"
        icon="inbox"
      />

      <div v-if="batch.status === 'PREVIEWED'" class="acts">
        <AppButton size="sm" :disabled="committing" @click="$emit('discard')"
          >放弃这个预览</AppButton
        >
        <AppButton
          size="sm"
          variant="primary"
          :disabled="committing"
          data-testid="commit-roster"
          @click="$emit('commit', batch)"
        >
          {{ committing ? "提交中…" : "确认并提交" }}
        </AppButton>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 名单 diff 预览面板（W2-18）。
 *
 * 只展示「新增 / 变更 / 未变」三类；**不展示「删除」**——后端不会因为文件里少了某个人
 * 就移除他（08 §2.4 #3），这一点在文案里显式说明，避免管理员误解。
 */
import { computed } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import { rosterChangeText, rosterKindText } from "@/shared/utils/adminLabels"
import { parseRosterDiff } from "../diff"
import type { RosterImport } from "../api"

const props = defineProps<{ batch: RosterImport | null; committing?: boolean }>()
defineEmits<{ commit: [batch: RosterImport]; discard: [] }>()

const view = computed(() => parseRosterDiff(props.batch?.diff))

const columns: TableColumn[] = [
  { key: "change", title: "变更" },
  { key: "studentId", title: "学号" },
  { key: "name", title: "姓名" },
  { key: "className", title: "班级" },
  { key: "college", title: "学院" },
  { key: "major", title: "专业" },
]

const rows = computed<Record<string, unknown>[]>(() =>
  view.value.rows.map((row) => ({
    ...row,
    change: rosterChangeText(row.change),
  })),
)

const changeTone = (label: unknown): "ok" | "wait" | "none" =>
  label === "新增" ? "ok" : label === "变更" ? "wait" : "none"

const padTwo = (value: number): string => (value < 10 ? "0" + value : String(value))

/** RFC 3339 → MM-DD HH:mm（不依赖浏览器时区展示，统一按本地解析后格式化） */
const formatDateTime = (input: unknown): string => {
  if (typeof input !== "string" || !input) return "—"
  const date = new Date(input)
  if (Number.isNaN(date.getTime())) return "—"
  return (
    padTwo(date.getMonth() + 1) +
    "-" +
    padTwo(date.getDate()) +
    " " +
    padTwo(date.getHours()) +
    ":" +
    padTwo(date.getMinutes())
  )
}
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
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.ok {
  margin: 0;
  font-size: 12px;
  color: var(--ok);
}
.warn {
  margin: 0;
  font-size: 12px;
  color: var(--warn);
}
.acts {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
