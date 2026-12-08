<template>
  <section class="page">
    <NoPermission v-if="forbidden" description="当前账号不是管理员，无法进入用户管理。" />

    <template v-else>
      <header class="page-h">
        <div>
          <h2>用户管理</h2>
          <p class="sub">筛选 / 改角色状态 / 重置密码；学号不可修改（需纠正走删号重建）。</p>
        </div>
      </header>

      <div class="card">
        <div class="card-b">
          <UserFilterBar
            :filters="filters"
            :loading="loading"
            @update:filters="applyFilters"
            @refresh="refresh"
            @reset="resetFilters"
          />
        </div>
      </div>

      <div class="card">
        <div class="card-b">
          <AdminUsersTable
            :rows="rows as unknown as Record<string, unknown>[]"
            :loading="loading"
            :error="errorText"
            @refresh="refresh"
            @edit="openEdit"
            @reset="askReset"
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

    <UserEditDialog :open="editOpen" :user="editing" @close="editOpen = false" @saved="onSaved" />
    <TempPasswordDialog :open="pwdOpen" :password="tempPassword" @close="closePasswordDialog" />
  </section>
</template>

<script setup lang="ts">
/**
 * 后台用户管理（W2-18）。
 *
 * 权限：ADMIN 才显示入口，但**不把隐藏当权限** —— 接口 403 时按「无权限」五态呈现。
 * 重置密码：临时密码只展示一次，关闭弹窗即清空内存中的值。
 */
import { onMounted, ref } from "vue"
import {
  AdminUsersTable,
  TempPasswordDialog,
  UserEditDialog,
  UserFilterBar,
  useAdminUsers,
  type AdminUser,
} from "@/features/admin-users"
import CursorPager from "@/shared/ui/CursorPager.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import { toast } from "@/shared/utils/toast"

const {
  filters,
  rows,
  loading,
  errorText,
  hasNext,
  hasPrev,
  depth,
  refresh,
  applyFilters,
  resetFilters,
  goNext,
  goPrev,
  resetPassword,
} = useAdminUsers()

const forbidden = ref(false)
const editOpen = ref(false)
const editing = ref<AdminUser | null>(null)
const pwdOpen = ref(false)
const tempPassword = ref("")

const openEdit = (user: AdminUser): void => {
  editing.value = user
  editOpen.value = true
}

const askReset = async (user: AdminUser): Promise<void> => {
  const result = await resetPassword(user)
  if (result.error) {
    if (result.error.includes("无权限")) forbidden.value = true
    toast.error(result.error)
    return
  }
  tempPassword.value = result.password
  pwdOpen.value = true
}

/** 关闭一次性密码弹窗：立刻从内存清掉密码（只展示一次） */
const closePasswordDialog = (): void => {
  pwdOpen.value = false
  tempPassword.value = ""
}

const onSaved = (): void => {
  editOpen.value = false
  toast.success("已保存")
  void refresh()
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
}
.page-h h2 {
  margin: 0 0 4px;
  font-size: 18px;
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
