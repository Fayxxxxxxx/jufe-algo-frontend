<template>
  <div class="table-block">
    <AppTable
      :columns="columns"
      :rows="rows"
      :loading="loading"
      :error="error"
      :row-key="(row) => String(row.id ?? '')"
      :empty-title="emptyTitle"
      :empty-description="emptyDescription"
      @retry="$emit('refresh')"
    >
      <template #cell-name="{ row }">
        <LongText :text="String(row.name ?? '') || '—'" />
      </template>
      <template #cell-role="{ row }">
        <span class="role">{{ userRoleLabel(row.role) }}</span>
      </template>
      <template #cell-status="{ row }">
        <span class="st" :class="statusTone(row.status)">{{ statusText(row.status) }}</span>
      </template>
      <template #cell-class="{ row }">
        <LongText :text="String(row.admin_class_name ?? '') || '未绑定'" />
      </template>
      <template #cell-actions="{ row }">
        <div class="acts">
          <AppButton
            size="sm"
            variant="ghost"
            data-testid="edit-user"
            @click="$emit('edit', asUser(row))"
            >设置</AppButton
          >
          <AppButton
            size="sm"
            variant="ghost"
            data-testid="reset-password"
            @click="$emit('reset', asUser(row))"
            >重置密码</AppButton
          >
          <AppButton
            v-if="canDelete && deletable(row)"
            size="sm"
            variant="danger"
            data-testid="delete-user"
            @click="$emit('delete', asUser(row))"
            >删除</AppButton
          >
        </div>
      </template>
    </AppTable>
  </div>
</template>

<script setup lang="ts">
/**
 * 后台用户表格（W2-18）。
 *
 * 学号（student_id）与邮箱（email）**不展示**：08 §0.1 规定 email 仅 ADMIN 可见、
 * student_id 仅本人/staff 且后台不允许改（422），展示也没有操作价值，索性不出现。
 *
 * 删除用户只对 ADMIN 可见（canDelete，由页面从 auth.isAdmin 传入），且隐藏 ADMIN 目标行：
 * 后端明确 403（不能删自己 / 其他 ADMIN），前端不给必然失败的操作入口。
 * 删除必须由父页面弹二次确认（不可逆），本组件只派发 delete 事件。
 */
import AppButton from "@/shared/ui/AppButton.vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import { statusText, statusTone } from "@/shared/utils/adminLabels"
import { userRoleLabel } from "@/shared/utils/role"
import type { AdminUser } from "../api"

const props = withDefaults(
  defineProps<{
    rows: Record<string, unknown>[]
    loading?: boolean
    error?: string
    emptyTitle?: string
    emptyDescription?: string
    /** 仅 ADMIN 为 true；false 时不渲染任何删除入口（教师账号页保持只读） */
    canDelete?: boolean
  }>(),
  {
    loading: false,
    error: "",
    emptyTitle: "没有匹配的用户",
    emptyDescription: "换个筛选条件，或确认名单/账号是否已创建",
    canDelete: false,
  },
)

defineEmits<{
  refresh: []
  edit: [user: AdminUser]
  reset: [user: AdminUser]
  delete: [user: AdminUser]
}>()

const columns: TableColumn[] = [
  { key: "username", title: "用户名" },
  { key: "name", title: "姓名" },
  { key: "role", title: "角色" },
  { key: "status", title: "状态" },
  { key: "class", title: "行政班" },
  { key: "actions", title: "操作", align: "right" },
]

const asUser = (row: Record<string, unknown>): AdminUser => row as unknown as AdminUser
/** 后端不允许删除 ADMIN 账号（含自己），这一行不给删除按钮 */
const deletable = (row: Record<string, unknown>): boolean => String(row.role ?? "") !== "ADMIN"
void props
</script>

<style scoped>
.table-block {
  width: 100%;
}
.role {
  font-size: 13px;
  color: var(--ink-2);
}
.acts {
  display: flex;
  justify-content: flex-end;
  gap: 4px;
}
</style>
