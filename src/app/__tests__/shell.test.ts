/**
 * 壳（App.vue）红点与导航可见性：
 * - 未登录不启动未读轮询（useUnreadCounts autoStart=false + watch 登录态）；
 * - 登录后 messages / broadcasts / total 分别渲染为徽标，超过 99 显示 99+；
 * - 退出登录停止轮询；
 * - 侧栏新分组按角色显示（所有人 / staff / admin）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { createMemoryHistory, createRouter } from "vue-router"
import { nextTick } from "vue"
import App from "@/App.vue"
import { useAuthStore } from "@/shared/stores/auth"

const unreadState = vi.hoisted(() => ({
  start: vi.fn(),
  stop: vi.fn(),
  messages: { value: 0 },
  broadcasts: { value: 0 },
  total: { value: 0 },
}))

vi.mock("@/features/task", async () => {
  const { computed } = await import("vue")
  return {
    useTaskBadge: () => ({
      count: computed(() => 0),
      loading: { value: false },
      refresh: vi.fn(),
    }),
  }
})

vi.mock("@/features/team", async () => {
  const { computed } = await import("vue")
  return {
    useTeamBadge: () => ({
      counts: { value: null },
      total: computed(() => 0),
      loading: { value: false },
      error: { value: "" },
      refresh: vi.fn(),
    }),
    onTeamBadgeUpdated: () => () => {},
  }
})

vi.mock("@/features/content", async () => {
  const { computed } = await import("vue")
  return {
    useUnreadCounts: () => ({
      counts: computed(() => ({
        messages: unreadState.messages.value,
        broadcasts: unreadState.broadcasts.value,
        total: unreadState.total.value,
      })),
      messages: computed(() => unreadState.messages.value),
      broadcasts: computed(() => unreadState.broadcasts.value),
      total: computed(() => unreadState.total.value),
      hasUnread: computed(() => unreadState.total.value > 0),
      loading: { value: false },
      errorText: { value: "" },
      started: { value: false },
      pausedByHidden: { value: false },
      refresh: vi.fn(),
      start: unreadState.start,
      stop: unreadState.stop,
    }),
  }
})

const buildRouter = () =>
  createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/:pathMatch(.*)*", name: "Any", component: { template: "<div />" } }],
  })

const mountShell = () =>
  mount(App, {
    global: {
      plugins: [buildRouter()],
      stubs: {
        AuthBrand: true,
        Footer: true,
        LoadingState: true,
        ToastNotification: true,
      },
    },
  })

const STUDENT = {
  id: "01930000-0000-7000-8000-000000000001",
  username: "s20230001",
  name: "张三",
  role: "STUDENT",
  student_id: "2202506853",
  avatar_url: "",
}

const signIn = (role = "STUDENT") => {
  useAuthStore().setSession({
    user: { ...STUDENT, role },
    csrf_token: "csrf-token",
    must_change_password: false,
  })
}

describe("壳导航与未读红点（W5）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    unreadState.start.mockClear()
    unreadState.stop.mockClear()
    unreadState.messages.value = 0
    unreadState.broadcasts.value = 0
    unreadState.total.value = 0
  })

  it("未登录不启动轮询，也不渲染社区与内容分组", async () => {
    const wrapper = mountShell()
    await nextTick()
    expect(unreadState.start).not.toHaveBeenCalled()
    expect(wrapper.text()).not.toContain("社区与内容")
    wrapper.unmount()
  })

  it("登录后启动轮询；messages/broadcasts/total 渲染为徽标（>99 显示 99+）", async () => {
    unreadState.messages.value = 120
    unreadState.broadcasts.value = 5
    unreadState.total.value = 125
    signIn()
    const wrapper = mountShell()
    await nextTick()
    expect(unreadState.start).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[data-testid="nav-total-badge"]').text()).toBe("99+")
    expect(wrapper.find('[data-testid="nav-messages-badge"]').text()).toBe("99+")
    expect(wrapper.find('[data-testid="nav-broadcasts-badge"]').text()).toBe("5")
    wrapper.unmount()
  })

  it("未读为 0 时不渲染徽标", async () => {
    signIn()
    const wrapper = mountShell()
    await nextTick()
    expect(wrapper.find('[data-testid="nav-total-badge"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="nav-messages-badge"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="nav-broadcasts-badge"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("退出登录后停止轮询", async () => {
    signIn()
    const wrapper = mountShell()
    await nextTick()
    expect(unreadState.start).toHaveBeenCalledTimes(1)
    useAuthStore().clearSession()
    await nextTick()
    expect(unreadState.stop).toHaveBeenCalled()
    wrapper.unmount()
  })

  it("侧栏内容管理仅 staff 可见，后台分组仅 admin 可见", async () => {
    signIn("STUDENT")
    const studentShell = mountShell()
    await nextTick()
    expect(studentShell.text()).toContain("社区与内容")
    expect(studentShell.text()).not.toContain("文化审核")
    expect(studentShell.text()).not.toContain("运维与系统")
    studentShell.unmount()

    setActivePinia(createPinia())
    signIn("TEACHER")
    const teacherShell = mountShell()
    await nextTick()
    expect(teacherShell.text()).toContain("文化审核")
    expect(teacherShell.text()).not.toContain("运维与系统")
    teacherShell.unmount()

    setActivePinia(createPinia())
    signIn("ADMIN")
    const adminShell = mountShell()
    await nextTick()
    expect(adminShell.text()).toContain("运维与系统")
    expect(adminShell.text()).toContain("后台首页")
    adminShell.unmount()
  })
})
