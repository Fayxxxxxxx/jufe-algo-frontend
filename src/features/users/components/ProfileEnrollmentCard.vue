<template>
  <section class="card">
    <div class="card-h">
      <div class="card-t">学籍信息</div>
      <div class="card-s">来自教务处名单导入，如需调整请联系管理员</div>
    </div>
    <div class="card-b">
      <dl class="rows">
        <div class="row">
          <dt>行政班</dt>
          <dd>{{ displayClass(adminClass) }}</dd>
        </div>
        <div class="row">
          <dt>选课班</dt>
          <dd>{{ displayClass(electiveClass) }}</dd>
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
    </div>
  </section>
</template>

<script setup lang="ts">
/** 学籍信息卡：只读；班级整体可空，空值统一「暂无信息」（A 核心 D11） */
import { computed } from "vue"
import { userStatusLabel } from "@/shared/utils/role"
import { displayClass, type ClassLike } from "@/shared/utils/class"

const props = defineProps<{
  adminClass: ClassLike | null
  electiveClass: ClassLike | null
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
</style>
