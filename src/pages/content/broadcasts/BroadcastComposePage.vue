<template>
  <section class="page">
    <NoPermission v-if="noPermission" description="只有助教、管理员和教师可以发送群发消息。">
      <AppButton @click="goNotifications">去消息中心</AppButton>
      <AppButton variant="primary" @click="goHome">回首页</AppButton>
    </NoPermission>

    <template v-else>
      <header class="page-h">
        <div>
          <h1 class="h1">发送群发消息</h1>
          <p class="sub">提交后立即 202 进入异步投递队列；投递进度在消息中心「我发出的」观察。</p>
        </div>
        <div class="acts">
          <AppButton size="sm" data-testid="compose-goto-inbox" @click="goNotifications"
            >消息中心</AppButton
          >
        </div>
      </header>

      <div v-if="queued" class="card" data-testid="queued">
        <div class="card-h">
          <div class="card-t">已进入发送队列</div>
          <div class="card-s">202 Accepted</div>
        </div>
        <div class="card-b queued-body">
          <p class="ok-line">《{{ queued.title }}》已受理，系统正在异步投递给全站用户。</p>
          <p v-if="delivered" class="muted" data-testid="delivered">
            已确认投递：可在消息中心「我发出的」看到这条群发。
          </p>
          <p v-else class="muted" data-testid="polling-hint">
            {{
              pausedByHidden
                ? "页面不可见，已暂停轮询；回到页面会自动继续。"
                : "正在轮询投递状态…（每 " + retryAfter + " 秒一次）"
            }}
          </p>
          <p v-if="pollError" class="bad" data-testid="poll-error">{{ pollError }}</p>
          <div class="acts">
            <AppButton size="sm" data-testid="compose-again" @click="reset">再发一条</AppButton>
            <AppButton variant="primary" size="sm" @click="goNotifications">去消息中心</AppButton>
          </div>
        </div>
      </div>

      <div v-else class="card">
        <div class="card-h">
          <div class="card-t">群发内容</div>
          <div class="card-s">标题 1..200 字 · 正文 1..20000 字（Markdown）</div>
        </div>
        <div class="card-b editor">
          <p v-if="errorText" class="bad" data-testid="compose-error">{{ errorText }}</p>

          <label class="fld">
            <span>标题</span>
            <input
              class="inp"
              type="text"
              maxlength="200"
              :value="title"
              placeholder="一句话说明这条群发"
              data-testid="broadcast-title"
              @input="onTitle"
            />
            <span v-if="titleError" class="bad" data-testid="title-error">{{ titleError }}</span>
          </label>

          <div class="fld">
            <span>正文（Markdown）</span>
            <MarkdownEditor
              :model-value="body"
              :disabled="submitting"
              placeholder="支持 Markdown（GFM）：标题 / 列表 / 链接 / 代码块…"
              @update:model-value="onBody"
            />
            <span v-if="bodyError" class="bad" data-testid="body-error">{{ bodyError }}</span>
          </div>

          <div class="foot">
            <span class="muted num">{{ body.length }} / 20000</span>
            <AppButton
              variant="primary"
              size="sm"
              :disabled="submitting"
              data-testid="broadcast-submit"
              @click="submit"
              >{{ submitting ? "提交中…" : "提交群发" }}</AppButton
            >
          </div>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
/**
 * 发送群发（W5-10，/broadcasts/new，staff）。
 *
 * - 表单先校验（title 1..200、body trim 后 1..20000），不合法不发请求；
 * - 提交成功只有 202 + Location + Retry-After：展示「已进入发送队列」，
 *   再按 Retry-After 轮询 GET /api/broadcasts?scope=sent 找该 id（找到即「已确认投递」）；
 * - 403 → 无权限五态；429 限流 / 409 冲突 / 400 校验 → 卡内错误条（不静默）；
 * - 页面隐藏暂停轮询，回到可见继续；卸载清理定时器。
 */
import { computed } from "vue"
import { useRouter } from "vue-router"
import { useBroadcastCompose } from "@/features/content"
import { useAuthStore } from "@/shared/stores/auth"
import AppButton from "@/shared/ui/AppButton.vue"
import MarkdownEditor from "@/shared/ui/markdown/MarkdownEditor.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import { toast } from "@/shared/utils/toast"

const auth = useAuthStore()
const router = useRouter()

const {
  title,
  body,
  submitting,
  errorText,
  titleError,
  bodyError,
  forbidden,
  queued,
  retryAfter,
  delivered,
  pausedByHidden,
  pollError,
  reset,
  submit: submitBroadcast,
} = useBroadcastCompose()

/** 角色不是 staff 直接走无权限五态（后端写接口仍会 403 二次校验） */
const noPermission = computed(() => forbidden.value || !auth.isStaff)

const goHome = (): void => {
  void router.push("/")
}

const goNotifications = (): void => {
  void router.push("/messages/notifications")
}

const onTitle = (event: Event): void => {
  title.value = (event.target as HTMLInputElement).value
}

const onBody = (value: string): void => {
  body.value = value
}

const submit = async (): Promise<void> => {
  const message = await submitBroadcast()
  if (message) {
    if (!noPermission.value && !titleError.value && !bodyError.value) toast.error(message)
    return
  }
  toast.success("已进入发送队列")
}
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
.acts {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.editor {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding-top: 12px;
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--ink-2);
  min-width: 0;
}
.foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  border-top: 1px solid var(--line-soft);
  padding-top: 12px;
}
.bad {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
}
.ok-line {
  margin: 0 0 8px;
  color: var(--ok);
  font-size: 13px;
  font-weight: var(--fw-medium);
}
.queued-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 12px;
}
.queued-body .acts {
  margin-top: 4px;
}
</style>
