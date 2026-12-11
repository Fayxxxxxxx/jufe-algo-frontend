<template>
  <section class="card">
    <div class="card-h">
      <div class="card-t">账号信息</div>
      <div class="card-s">用户名可自行修改；姓名来自教务处名单，不可修改</div>
    </div>
    <div class="card-b">
      <ErrorState v-if="errorText" :title="errorTitle" :message="errorText" @retry="save" />

      <dl class="rows">
        <div class="row">
          <dt>用户名</dt>
          <dd>@{{ user?.username ?? "—" }}</dd>
        </div>
        <div class="row">
          <dt>姓名</dt>
          <dd>
            {{ user?.name ?? "—" }}
            <span class="muted">（只读，来自教务处名单）</span>
          </dd>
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
          <span>新用户名</span>
          <input
            v-model.trim="usernameInput"
            name="username"
            autocomplete="username"
            :disabled="saving"
            maxlength="32"
          />
          <em v-if="usernameError" class="err">{{ usernameError }}</em>
        </label>
        <div class="actions">
          <AppButton
            variant="primary"
            type="submit"
            :disabled="!canSave"
            data-testid="save-username"
          >
            {{ saving ? "保存中…" : "保存用户名" }}
          </AppButton>
        </div>
      </form>
      <p class="tips">用户名 3..32 位，只能使用字母、数字或下划线；保存后下次登录请用新用户名。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 账号信息卡：用户名可改、姓名只读、无邮箱。
 *
 * PATCH /api/users/{id} 只传 username；name/email/student_id 一律不传
 * （name/email 为未声明字段、student_id 拒改，服务端会 400/422）。
 * 保存成功把最新 UserDetail 交给页面，由页面更新 auth store 与提示。
 */
import { computed, ref, watch } from "vue"
import { updateUsername, type UserDetail } from "../api"
import { problemMessage } from "@/shared/api/problem"
import { userRoleLabel } from "@/shared/utils/role"
import AppButton from "@/shared/ui/AppButton.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"

const props = defineProps<{ user: UserDetail | null }>()
const emit = defineEmits<{ saved: [user: UserDetail] }>()

const usernameInput = ref("")
const saving = ref(false)
const errorText = ref("")
const errorTitle = ref("保存失败")

const currentUsername = computed(() => props.user?.username ?? "")
const roleLabel = computed(() => (props.user ? userRoleLabel(props.user.role) : "—"))
const studentIdLabel = computed(() => props.user?.student_id || "未绑定")

const usernameError = computed(() => {
  const value = usernameInput.value
  if (!value) return "用户名不能为空"
  if (!/^[A-Za-z0-9_]{3,32}$/.test(value)) return "用户名需为 3..32 位字母、数字或下划线"
  return ""
})

const dirty = computed(() => usernameInput.value !== currentUsername.value)
const canSave = computed(
  () => Boolean(props.user) && !saving.value && dirty.value && !usernameError.value,
)

const syncFromProps = (): void => {
  usernameInput.value = currentUsername.value
  errorText.value = ""
}
watch(() => [props.user?.id, props.user?.username], syncFromProps, { immediate: true })

const save = async (): Promise<void> => {
  if (saving.value || !props.user) return
  errorText.value = ""
  if (usernameError.value) return
  if (!dirty.value) return
  saving.value = true
  const result = await updateUsername(props.user.id, usernameInput.value)
  saving.value = false
  if (result.problem) {
    errorTitle.value =
      result.problem.code === "ALREADY_EXISTS"
        ? "用户名已被占用"
        : result.problem.code === "UNPROCESSABLE"
          ? "用户名格式不正确"
          : "保存失败"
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
  min-width: 0;
  overflow-wrap: anywhere;
}
.muted {
  font-size: 12px;
  color: var(--ink-3);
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
.tips {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
</style>
