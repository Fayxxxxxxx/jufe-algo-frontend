<template>
  <ErrorBoundary>
    <div class="app-shell">
      <aside class="sidebar" :class="{ 'is-open': sidebarOpen }">
        <div class="brand">
          <AuthBrand />
        </div>
        <nav class="nav" aria-label="主导航">
          <!-- 菜单唯一来源：src/app/nav.ts（label/icon/route/role/badge）；这里只渲染，不写死页面 -->
          <template v-for="section in navSections" :key="section.key">
            <div v-if="section.label" class="nav-group">
              <span>{{ section.label }}</span>
              <span
                v-if="section.badge === 'total-unread' && totalBadge"
                class="badge wa nav-badge"
                data-testid="nav-total-badge"
                :title="'共 ' + unread.total.value + ' 条未读'"
                >{{ totalBadge }}</span
              >
            </div>
            <RouterLink
              v-for="item in section.items"
              :key="item.key"
              class="nav-item"
              :to="item.route"
            >
              <span>{{ item.label }}</span>
              <span
                v-if="item.badge && badgeText(item.badge)"
                class="badge wa nav-badge"
                :data-testid="badgeTestId(item.badge)"
                :title="badgeTitle(item.badge)"
                >{{ badgeText(item.badge) }}</span
              >
            </RouterLink>
          </template>
        </nav>
        <div class="sidebar-foot">
          <button class="theme-toggle" type="button" @click="cycleTheme">
            {{ themeLabel }}
          </button>
        </div>
      </aside>

      <div class="main">
        <header class="topbar">
          <button
            class="menu-btn"
            type="button"
            aria-label="切换菜单"
            @click="sidebarOpen = !sidebarOpen"
          >
            ☰
          </button>
          <div class="topbar-title">
            <div class="t">{{ route.meta.title || "JUFE Algo" }}</div>
            <div v-if="route.meta.subtitle" class="s">{{ route.meta.subtitle }}</div>
          </div>
        </header>

        <main class="content">
          <div v-if="auth.loading && !auth.initialized" class="boot">
            <LoadingState title="正在恢复会话" subtitle="" :height="160" />
          </div>
          <RouterView v-else />
        </main>

        <Footer />
      </div>

      <ToastNotification />
    </div>
  </ErrorBoundary>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { RouterLink, RouterView, useRoute } from "vue-router"
import { useAuthStore } from "@/shared/stores/auth"
import { useUnreadCounts } from "@/features/content"
import { useTaskBadge } from "@/features/task"
import { onTeamBadgeUpdated, useTeamBadge } from "@/features/team"
import {
  applyTheme,
  readStoredThemeChoice,
  resolveTheme,
  systemPrefersDark,
  watchSystemTheme,
  writeStoredThemeChoice,
  THEME_CHOICES,
  type ThemeChoice,
} from "@/shared/utils/theme"
import { AuthBrand } from "@/features/auth"
import { formatUnreadBadge, visibleNavSections, type NavBadgeKey } from "@/app/nav"
import Footer from "@/app/layout/Footer.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import ToastNotification from "@/shared/ui/ToastNotification.vue"
import ErrorBoundary from "@/app/ErrorBoundary.vue"

const route = useRoute()
const auth = useAuthStore()
const { count: taskBadge } = useTaskBadge()
const { total: teamBadge, refresh: refreshTeamBadge } = useTeamBadge()
const sidebarOpen = ref(false)

/* 团队红点：登录态变化 / 团队写操作事件后重拉；教师恒 0（composable 内部处理） */
let offTeamBadge: (() => void) | null = null
onMounted(() => {
  offTeamBadge = onTeamBadgeUpdated(() => {
    void refreshTeamBadge()
  })
})
onBeforeUnmount(() => {
  offTeamBadge?.()
  offTeamBadge = null
})
watch(
  () => [auth.isLogin, auth.user?.id] as const,
  () => {
    void refreshTeamBadge()
  },
  { immediate: true },
)

/** 侧栏菜单（唯一来源 nav.ts）：角色过滤只影响显示，权限仍由守卫与后端二次校验 */
const navSections = computed(() =>
  visibleNavSections({
    isLogin: auth.isLogin,
    isTeacher: auth.isTeacher,
    isStaff: auth.isStaff,
    isAdmin: auth.isAdmin,
  }),
)

/* ---------------- 内容红点（W5-10）：未登录不轮询 ---------------- */
const unread = useUnreadCounts({ autoStart: false })
const messagesBadge = computed(() => formatUnreadBadge(unread.messages.value))
const broadcastsBadge = computed(() => formatUnreadBadge(unread.broadcasts.value))
const totalBadge = computed(() => formatUnreadBadge(unread.total.value))

/* 菜单徽标：nav.ts 只声明挂哪个入口，数字与 title 在这里统一取 */
const BADGE_TESTIDS: Record<NavBadgeKey, string> = {
  task: "task-badge",
  team: "team-badge",
  messages: "nav-messages-badge",
  broadcasts: "nav-broadcasts-badge",
}
const badgeText = (key: NavBadgeKey): string => {
  switch (key) {
    case "task":
      return formatUnreadBadge(taskBadge.value)
    case "team":
      return formatUnreadBadge(teamBadge.value)
    case "messages":
      return messagesBadge.value
    case "broadcasts":
      return broadcastsBadge.value
  }
}
const badgeTestId = (key: NavBadgeKey): string => BADGE_TESTIDS[key]
const badgeTitle = (key: NavBadgeKey): string => {
  switch (key) {
    case "task":
      return taskBadge.value + " 个待办任务"
    case "team":
      return teamBadge.value + " 条团队待办"
    case "messages":
      return unread.messages.value + " 条未读私信"
    case "broadcasts":
      return unread.broadcasts.value + " 条未读群发"
  }
}

// 只在登录态启动轮询：登录页 / 未登录不发未读请求，退出即停
watch(
  () => auth.isLogin,
  (loggedIn) => {
    if (loggedIn) unread.start()
    else unread.stop()
  },
  { immediate: true },
)

/* ---------------- 主题（F04）：四档选择 + 三主题应用 ---------------- */
const choice = ref<ThemeChoice>(
  readStoredThemeChoice(typeof localStorage === "undefined" ? null : localStorage),
)

const themeLabel = computed(
  () => THEME_CHOICES.find((item) => item.key === choice.value)?.label ?? "系统",
)

const syncTheme = (): void => {
  const resolved = resolveTheme(choice.value, systemPrefersDark())
  applyTheme(resolved)
}

const cycleTheme = (): void => {
  const index = THEME_CHOICES.findIndex((item) => item.key === choice.value)
  const next = THEME_CHOICES[(index + 1) % THEME_CHOICES.length]
  if (!next) return
  choice.value = next.key
  writeStoredThemeChoice(next.key)
  syncTheme()
}

let unwatchSystem: (() => void) | null = null
onMounted(() => {
  syncTheme()
  unwatchSystem = watchSystemTheme(() => {
    if (choice.value === "system") syncTheme()
  })
})
onBeforeUnmount(() => {
  unwatchSystem?.()
  unwatchSystem = null
})
watch(choice, syncTheme)
</script>

<style scoped>
.app-shell {
  display: flex;
  min-height: 100vh;
  background: var(--bg);
  color: var(--ink);
  font-family: var(--font);
}
.sidebar {
  width: 220px;
  flex: 0 0 220px;
  border-right: 1px solid var(--line);
  background: var(--card);
  padding: 16px 12px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.brand {
  padding: 4px 8px;
}
.nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.nav-group {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 12px 0 4px;
  padding: 0 10px;
  font-size: 11px;
  font-weight: var(--fw-medium);
  color: var(--ink-3);
  letter-spacing: 0.04em;
}
.nav-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border-radius: var(--r-ctl);
  color: var(--ink-2);
  text-decoration: none;
  font-size: 13px;
  font-weight: var(--fw-medium);
}
.nav-badge {
  min-width: 18px;
  height: 18px;
  padding: 0 6px;
  border-radius: var(--r-pill);
  font-size: 10px;
  line-height: 18px;
}
.nav-item.router-link-active {
  background: var(--card-2);
  color: var(--primary);
}
.nav-badge {
  margin-left: auto;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 9px;
  background: var(--bad);
  color: var(--primary-ink);
  font-size: 10px;
  font-weight: var(--fw-bold);
  line-height: 18px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.sidebar-foot {
  margin-top: auto;
}
.theme-toggle {
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink-2);
  font-family: var(--font);
  font-size: 12px;
  cursor: pointer;
}
.main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.topbar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 20px;
  border-bottom: 1px solid var(--line);
  background: var(--card);
}
.menu-btn {
  display: none;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink-2);
  padding: 4px 10px;
  cursor: pointer;
}
.topbar-title .t {
  font-size: 15px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}
.topbar-title .s {
  font-size: 12px;
  color: var(--ink-3);
}
.content {
  flex: 1;
  padding: 20px;
}
.boot {
  max-width: 720px;
}
@media (max-width: 860px) {
  .sidebar {
    position: fixed;
    inset: 0 auto 0 0;
    z-index: 40;
    transform: translateX(-100%);
    transition: transform 0.2s ease;
  }
  .sidebar.is-open {
    transform: translateX(0);
  }
  .menu-btn {
    display: inline-flex;
  }
}
</style>
