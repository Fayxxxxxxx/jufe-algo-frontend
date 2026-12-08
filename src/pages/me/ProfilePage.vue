<template>
  <section class="page">
    <LoadingState v-if="loading" title="正在读取资料" subtitle="会话与学籍信息" />

    <ErrorState v-else-if="loadError" title="资料加载失败" :message="loadError" @retry="load" />

    <template v-else>
      <p v-if="auth.mustChangePassword" class="warn-banner">
        当前使用的是初始/临时密码，请先修改密码后再使用其它功能。
      </p>

      <ProfileAccountCard :user="profile" :email="profile?.email ?? null" @saved="onSaved" />
      <ProfileEnrollmentCard
        :admin-class-name="profile?.admin_class_name ?? null"
        :elective-class-name="profile?.elective_class_name ?? null"
        :student-id="profile?.student_id ?? null"
        :status="profile?.status ?? null"
      />
      <ChangePasswordCard @changed="onPasswordChanged" />
      <ProfileActionsCard @logout="onLogout" />
    </template>
  </section>
</template>

<script setup lang="ts">
/**
 * 我的资料（W2-17）：账号信息 / 学籍信息 / 改密 / 退出。
 *
 * 数据来源：GET /api/users/{id}（本人）。email 仅 ADMIN 可见（08 §0.1），
 * 非管理员拿到 null 时按「未公开」展示，不报错。
 * must_change_password=true 时本页是唯一可达的私有页（其它私有接口 403 FAILED_PRECONDITION）。
 */
import { onMounted, ref } from "vue"
import { useRouter } from "vue-router"
import { useAuthStore } from "@/shared/stores/auth"
import { problemMessage } from "@/shared/api/problem"
import {
  fetchUser,
  ProfileAccountCard,
  ProfileEnrollmentCard,
  ProfileActionsCard,
  type User,
} from "@/features/users"
import { ChangePasswordCard } from "@/features/auth"
import { toast } from "@/shared/utils/toast"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"

const auth = useAuthStore()
const router = useRouter()

const profile = ref<User | null>(null)
const loading = ref(true)
const loadError = ref("")

const load = async (): Promise<void> => {
  const id = auth.user?.id
  if (!id) {
    loading.value = false
    loadError.value = "会话缺少用户标识，请重新登录。"
    return
  }
  loading.value = true
  loadError.value = ""
  const result = await fetchUser(id)
  loading.value = false
  if (result.problem) {
    loadError.value = problemMessage(result.problem)
    return
  }
  profile.value = result.data
}

const onSaved = (next: User): void => {
  profile.value = next
  toast.success("资料已更新")
}

const onPasswordChanged = async (): Promise<void> => {
  auth.markPasswordChanged()
  toast.success("密码已修改，请重新登录")
  await auth.logout()
  await router.replace({ path: "/login", query: { changed: "1" } })
}

const onLogout = async (): Promise<void> => {
  await auth.logout()
  await router.replace("/login")
}

onMounted(load)
</script>

<style scoped>
.page {
  max-width: 860px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.warn-banner {
  margin: 0;
  padding: 10px 14px;
  border: 1px solid var(--warn);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--warn);
  font-size: 12px;
}
</style>
