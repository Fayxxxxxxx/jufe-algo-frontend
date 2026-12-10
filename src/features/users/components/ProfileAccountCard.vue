<template>
  <section class="card">
    <div class="card-h">
      <div class="card-t">账号信息</div>
      <div class="card-s">用户名不可修改；姓名与邮箱可自行更新</div>
    </div>
    <div class="card-b">
      <ErrorState v-if="errorText" :title="errorTitle" :message="errorText" @retry="save" />

      <dl class="rows">
        <div class="row">
          <dt>用户名</dt>
          <dd>{{ user?.username ?? "—" }}</dd>
        </div>
        <div class="row">
          <dt>角色</dt>
          <dd>{{ roleLabel }}</dd>
        </div>
        <div class="row">
          <dt>学号</dt>
          <dd>{{ studentIdLabel }}</dd>
        </div>
      </dl>

      <form class="form" data-testid="profile-form" novalidate @submit.prevent="save">
        <label class="fld">
          <span>姓名</span>
          <input v-model.trim="name" name="name" :disabled="saving" maxlength="64" />
          <em v-if="fieldError.name" class="err">{{ fieldError.name }}</em>
        </label>
        <label class="fld">
          <span>邮箱{{ emailVisible ? "" : "（仅管理员可见，当前按未公开处理）" }}</span>
          <input
            v-model.trim="emailInput"
            name="email"
            type="email"
            autocomplete="email"
            :disabled="saving || !emailVisible"
          />
          <em v-if="fieldError.email" class="err">{{ fieldError.email }}</em>
        </label>
        <div class="actions">
          <AppButton variant="primary" type="submit" :disabled="saving">
            {{ saving ? "保存中…" : "保存资料" }}
          </AppButton>
        </div>
      </form>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 账号信息卡（W2-17）。
 * PATCH /api/users/{id} 只传 name/email；student_id 是拒改字段（出现即 422），本卡不提供输入。
 */
import { computed, reactive, ref, watch } from "vue"
import { updateUser, type User } from "../api"
import { problemMessage } from "@/shared/api/problem"
import { userRoleLabel } from "@/shared/utils/role"
import AppButton from "@/shared/ui/AppButton.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"

const props = defineProps<{ user: User | null; email: string | null }>()
const emit = defineEmits<{ saved: [user: User] }>()

const name = ref("")
const emailInput = ref("")
const saving = ref(false)
const errorText = ref("")
const errorTitle = ref("保存失败")
const fieldError = reactive({ name: "", email: "" })

const emailVisible = computed(() => props.email !== null && props.email !== undefined)
const roleLabel = computed(() => (props.user ? userRoleLabel(props.user.role) : "—"))
const studentIdLabel = computed(() => props.user?.student_id ?? "未绑定")

const syncFromProps = (): void => {
  name.value = props.user?.name ?? ""
  emailInput.value = props.email ?? ""
}
watch(() => [props.user?.id, props.user?.name, props.email], syncFromProps, { immediate: true })

const validate = (): boolean => {
  fieldError.name = name.value ? "" : "姓名不能为空"
  fieldError.email =
    emailVisible.value && emailInput.value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailInput.value)
      ? "邮箱格式不正确"
      : ""
  return !fieldError.name && !fieldError.email
}

const save = async (): Promise<void> => {
  if (saving.value) return
  errorText.value = ""
  if (!props.user || !validate()) return
  saving.value = true
  // 只提交可改字段：student_id 一律不传（422 拒改）
  const patch: { name?: string; email?: string | null } = { name: name.value }
  if (emailVisible.value) patch.email = emailInput.value ? emailInput.value : null
  const result = await updateUser(props.user.id, patch)
  saving.value = false
  if (result.problem) {
    errorTitle.value = result.problem.code === "UNPROCESSABLE" ? "该字段不可修改" : "保存失败"
    errorText.value = problemMessage(result.problem)
    return
  }
  if (result.data) emit("saved", result.data)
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
  gap: 14px;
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
.form {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
  align-items: end;
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-2);
}
.fld input {
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink);
  font-family: var(--font);
  font-size: 13px;
}
.err {
  color: var(--bad);
  font-size: 12px;
  font-style: normal;
}
.actions {
  display: flex;
  justify-content: flex-end;
}
</style>
