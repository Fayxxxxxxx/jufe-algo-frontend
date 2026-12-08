<template>
  <section class="page">
    <NoPermission
      v-if="forbidden && !loading"
      :description="errorText || '当前账号角色不能绑定 OJ（教师无 OJ 段）。'"
    />

    <template v-else>
      <header class="page-h">
        <div>
          <h2>OJ 绑定与同步</h2>
          <p class="sub">
            6 个平台；洛谷 / QOJ 只能由浏览器插件同步。同步进度来自 OJ 服务，不是统计数据。
          </p>
        </div>
        <div class="acts">
          <AppButton size="sm" :disabled="loading" data-testid="oj-refresh" @click="load">
            刷新
          </AppButton>
        </div>
      </header>

      <ErrorState
        v-if="errorText && !loading"
        title="绑定列表加载失败"
        :message="errorText"
        @retry="load"
      />

      <div v-else class="card">
        <div class="card-h">
          <div class="card-t">我的绑定</div>
          <div class="card-s">已绑定 {{ boundCount }} / {{ PLATFORM_META.length }} 个平台</div>
        </div>
        <div class="card-b">
          <LoadingState v-if="loading" title="正在读取绑定" subtitle="" :height="120" />
          <OjAccountTable
            v-else
            :rows="rows"
            @bind="openBind"
            @rebind="openRebind"
            @unbind="askUnbind"
            @sync-state="showSyncState"
          />
        </div>
      </div>

      <PluginAuthorizationList
        :rows="authorizationRows"
        :loading="authLoading"
        :error-text="authError"
        @reload="loadAuthorizations"
        @revoke="revokeAuthorization"
      />

      <PluginAuthorizePanel
        :create-handler="createAuthorization"
        @created="onAuthorizationCreated"
      />
      <PluginGrantPanel :grant="grant" @dismiss="dismissGrant" />
    </template>

    <OjBindDialog
      :open="bindOpen"
      :meta="bindMeta"
      :account="bindAccount"
      :submit-handler="submitBind"
      @close="bindOpen = false"
      @done="onBindDone"
    />

    <ConfirmDialog
      :open="unbindOpen"
      title="解绑 OJ 账号"
      :message="unbindMessage"
      confirm-text="确认解绑"
      danger
      :busy="unbinding"
      @confirm="confirmUnbind"
      @cancel="cancelUnbind"
    />

    <SyncStatePanel
      :open="syncOpen"
      :meta="syncMeta"
      :state="syncState.state.value"
      :loading="syncState.loading.value"
      :polling="syncState.polling.value"
      :paused-by-hidden="syncState.pausedByHidden.value"
      :error-text="syncState.errorText.value"
      @close="closeSync"
      @refresh="syncState.refresh"
      @stop="syncState.stop"
    />
  </section>
</template>

<script setup lang="ts">
/**
 * OJ 绑定与同步进度（W3e-01/02，P08 /me/oj）。
 *
 * - 绑定/换绑/解绑都二次确认（解绑会清该平台历史数据，必须显式确认）。
 * - 同步进度来自 OJI sync-state 轮询；离开 QUEUED/RUNNING 自动停，页面隐藏暂停。
 * - 插件授权：不假设插件已装；claim_code 只展示一次。
 */
import { computed, onMounted, ref } from "vue"
import {
  OjAccountTable,
  OjBindDialog,
  PLATFORM_META,
  PluginAuthorizationList,
  PluginAuthorizePanel,
  PluginGrantPanel,
  SyncStatePanel,
  useOjAccounts,
  usePluginAuthorizations,
  useSyncState,
  type OJAccount,
  type PlatformMeta,
} from "@/features/oj"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import AppButton from "@/shared/ui/AppButton.vue"
import ConfirmDialog from "@/shared/ui/ConfirmDialog.vue"
import { toast } from "@/shared/utils/toast"

const { rows, boundCount, loading, errorText, forbidden, load, bind, rebind, unbind } =
  useOjAccounts()
const {
  items: authorizations,
  loading: authLoading,
  errorText: authError,
  grant,
  load: loadAuthorizations,
  create: createAuthorization,
  dismissGrant,
  revoke,
} = usePluginAuthorizations()
const syncState = useSyncState()

const bindOpen = ref(false)
const bindMeta = ref<PlatformMeta | null>(null)
const bindAccount = ref<OJAccount | null>(null)
const syncOpen = ref(false)
const syncMeta = ref<PlatformMeta | null>(null)
const unbindOpen = ref(false)
const pendingUnbind = ref<OJAccount | null>(null)
const unbinding = ref(false)

const unbindMessage = computed(() =>
  pendingUnbind.value
    ? "解绑会同时删除该平台在站内的历史数据（提交、AC、平台统计等），且无法恢复。确定解绑 " +
      pendingUnbind.value.username +
      " 吗？"
    : "",
)

const authorizationRows = computed(
  () => authorizations.value as unknown as Record<string, unknown>[],
)

const openBind = (meta: PlatformMeta): void => {
  bindMeta.value = meta
  bindAccount.value = null
  bindOpen.value = true
}

const openRebind = (meta: PlatformMeta, account: OJAccount): void => {
  bindMeta.value = meta
  bindAccount.value = account
  bindOpen.value = true
}

/** 弹窗与页面共用同一份状态：这里注入真正的请求 */
const submitBind = async (username: string): Promise<string> => {
  if (!bindMeta.value) return "平台选择异常"
  if (bindAccount.value) return rebind(bindAccount.value.id, username)
  return bind(bindMeta.value.platform, username)
}

const onBindDone = (): void => {
  bindOpen.value = false
  toast.success("已保存绑定")
}

const askUnbind = (account: OJAccount): void => {
  pendingUnbind.value = account
  unbindOpen.value = true
}

const cancelUnbind = (): void => {
  unbindOpen.value = false
  pendingUnbind.value = null
}

const confirmUnbind = async (): Promise<void> => {
  if (!pendingUnbind.value) return
  unbinding.value = true
  const message = await unbind(pendingUnbind.value.id)
  unbinding.value = false
  unbindOpen.value = false
  pendingUnbind.value = null
  if (message) {
    toast.error(message)
    return
  }
  toast.success("已解绑")
}

const showSyncState = async (account: OJAccount): Promise<void> => {
  syncMeta.value = PLATFORM_META.find((item) => item.platform === account.platform) ?? null
  syncOpen.value = true
  await syncState.start(account.id)
}

const closeSync = (): void => {
  syncState.stop()
  syncOpen.value = false
}

const onAuthorizationCreated = (): void => {
  void loadAuthorizations()
}

const revokeAuthorization = async (auth: { id: string }): Promise<void> => {
  const message = await revoke(auth.id)
  if (message) {
    toast.error(message)
    return
  }
  toast.success("已撤销该授权")
}

onMounted(async () => {
  await Promise.all([load(), loadAuthorizations()])
})
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 960px;
}
.page-h {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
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
.acts {
  display: flex;
  gap: 8px;
}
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
  padding: 4px 16px;
}
</style>
