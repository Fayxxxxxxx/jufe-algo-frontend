<template>
  <ErrorBoundary>
    <div class="app-shell">
      <aside class="sidebar" :class="{ 'is-open': sidebarOpen }">
        <div class="brand">
          <AuthBrand />
        </div>
        <nav class="nav" aria-label="主导航">
          <RouterLink class="nav-item" to="/">主页</RouterLink>
          <RouterLink v-if="auth.isLogin" class="nav-item" to="/me/profile">我的资料</RouterLink>
          <RouterLink v-if="showOjNav" class="nav-item" to="/me/oj">OJ 绑定</RouterLink>
          <RouterLink v-if="auth.isLogin" class="nav-item" to="/rank">排行榜</RouterLink>
          <RouterLink v-if="auth.isLogin" class="nav-item" to="/tasks">
            <span>任务</span>
            <span v-if="taskBadge > 0" class="nav-badge" data-testid="task-badge">
              {{ taskBadge > 99 ? "99+" : taskBadge }}
            </span>
          </RouterLink>
          <RouterLink v-if="auth.isLogin" class="nav-item" to="/teams">
            <span>团队</span>
            <span v-if="teamBadge > 0" class="nav-badge" data-testid="team-badge">
              {{ teamBadge > 99 ? "99+" : teamBadge }}
            </span>
          </RouterLink>
          <RouterLink v-if="auth.isLogin" class="nav-item" to="/teams/applications">
            入队申请
          </RouterLink>
          <RouterLink v-if="auth.isLogin" class="nav-item" to="/contests">比赛</RouterLink>
          <RouterLink v-if="auth.isLogin" class="nav-item" to="/contest-calendar"
            >比赛赛历</RouterLink
          >

          <!-- 社区与内容：所有登录用户可见（隐藏 ≠ 权限，守卫与后端仍会拦） -->
          <template v-if="auth.isLogin">
            <div class="nav-group">
              <span>社区与内容</span>
              <span
                v-if="totalBadge"
                class="badge wa nav-badge"
                data-testid="nav-total-badge"
                :title="'共 ' + unread.total.value + ' 条未读'"
                >{{ totalBadge }}</span
              >
            </div>
            <RouterLink class="nav-item" to="/culture">文化天地</RouterLink>
            <RouterLink class="nav-item" to="/bulletins">公告</RouterLink>
            <RouterLink class="nav-item" to="/messages">
              私信
              <span
                v-if="messagesBadge"
                class="badge wa nav-badge"
                data-testid="nav-messages-badge"
                :title="unread.messages.value + ' 条未读私信'"
                >{{ messagesBadge }}</span
              >
            </RouterLink>
            <RouterLink class="nav-item" to="/messages/notifications">
              消息中心
              <span
                v-if="broadcastsBadge"
                class="badge wa nav-badge"
                data-testid="nav-broadcasts-badge"
                :title="unread.broadcasts.value + ' 条未读群发'"
                >{{ broadcastsBadge }}</span
              >
            </RouterLink>
            <RouterLink class="nav-item" to="/me/exports">我的导出</RouterLink>
          </template>

          <!-- 内容管理：staff（助教 / 教师 / 管理员） -->
          <template v-if="auth.isStaff">
            <div class="nav-group">内容管理</div>
            <RouterLink class="nav-item" to="/culture/review">文化审核</RouterLink>
            <RouterLink class="nav-item" to="/bulletins/new">发布公告</RouterLink>
            <RouterLink class="nav-item" to="/broadcasts/new">发送群发</RouterLink>
          </template>

          <!-- 后台入口：只对管理员显示（隐藏 ≠ 权限，守卫与后端仍会拦） -->
          <template v-if="auth.isAdmin">
            <div class="nav-group">后台管理</div>
            <RouterLink class="nav-item" to="/admin/users">用户管理</RouterLink>
            <RouterLink class="nav-item" to="/admin/teachers">教师账号</RouterLink>
            <RouterLink class="nav-item" to="/admin/roster">名单导入</RouterLink>
            <RouterLink class="nav-item" to="/admin/classes">班级管理</RouterLink>
            <RouterLink class="nav-item" to="/admin/teams">团队治理</RouterLink>
            <RouterLink class="nav-item" to="/admin/tasks">任务管理</RouterLink>
            <RouterLink class="nav-item" to="/admin/sync-jobs">同步作业</RouterLink>
            <RouterLink class="nav-item" to="/admin/operation-logs">操作日志</RouterLink>
            <RouterLink class="nav-item" to="/admin/system-configs">系统配置</RouterLink>
          </template>

          <RouterLink v-if="!auth.isLogin" class="nav-item" to="/login">登录</RouterLink>
          <RouterLink v-if="!auth.isLogin" class="nav-item" to="/register">注册 / 认领</RouterLink>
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
import { formatUnreadBadge } from "@/app/nav"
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

/** 教师没有 OJ 段（绑定接口 403），入口也不显示 */
const showOjNav = computed(() => auth.isLogin && !auth.isTeacher)

/* ---------------- 内容红点（W5-10）：未登录不轮询 ---------------- */
const unread = useUnreadCounts({ autoStart: false })
const messagesBadge = computed(() => formatUnreadBadge(unread.messages.value))
const broadcastsBadge = computed(() => formatUnreadBadge(unread.broadcasts.value))
const totalBadge = computed(() => formatUnreadBadge(unread.total.value))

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
