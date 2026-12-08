<template>
  <section class="card">
    <div class="card-h">
      <div class="card-t">学籍信息</div>
      <div class="card-s">来自名单导入（ORG）；如需调整请联系管理员</div>
    </div>
    <div class="card-b">
      <dl class="rows">
        <div class="row">
          <dt>行政班</dt>
          <dd>{{ adminClassName || "未绑定" }}</dd>
        </div>
        <div class="row">
          <dt>选班班</dt>
          <dd>{{ electiveClassName || "未绑定" }}</dd>
        </div>
        <div class="row">
          <dt>学号</dt>
          <dd>{{ studentId || "未绑定" }}</dd>
        </div>
        <div class="row">
          <dt>状态</dt>
          <dd>{{ statusLabel }}</dd>
        </div>
      </dl>
      <p v-if="!adminClassName && !electiveClassName" class="tips">
        没有班级信息通常表示名单尚未导入，或认领时未匹配到记录。
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
/** 学籍信息卡（W2-17）：只读，数据来自 GET /api/users/{id} 的 org 投影字段 */
import { computed } from "vue"
import { userStatusLabel } from "@/shared/utils/role"

const props = defineProps<{
  adminClassName: string | null
  electiveClassName: string | null
  studentId: string | null
  status: string | null
}>()

const statusLabel = computed(() => (props.status ? userStatusLabel(props.status) : "—"))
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
  gap: 10px;
}
.rows {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 8px 16px;
}
.row {
  display: flex;
  gap: 8px;
  font-size: 13px;
}
.row dt {
  color: var(--ink-3);
  min-width: 56px;
}
.row dd {
  margin: 0;
  color: var(--ink);
}
.tips {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
</style>
