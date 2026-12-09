/**
 * 壳（App.vue）：顶栏删除后的标题/侧栏/账号区、未读红点与导航可见性。
 * - 未登录不启动未读轮询（useUnreadCounts autoStart=false + watch 登录态）；
 * - 登录后 messages / broadcasts / total 分别渲染为徽标，超过 99 显示 99+；
 * - 退出登录停止轮询；
 * - 侧栏新分组按角色显示（所有人 / staff / admin）；
 * - 折叠 / 展开、折叠态 logo 红点、底部账号菜单。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { flushPromises, mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { createMemoryHistory, createRouter } from "vue-router"
import { nextTick } from "vue"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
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

const mountShell = (router = buildRouter()) =>
  mount(App, {
    global: {
      plugins: [router],
      stubs: {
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

describe("壳：顶栏删除与侧栏折叠（PR1）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    unreadState.messages.value = 0
    unreadState.broadcasts.value = 0
    unreadState.total.value = 0
  })

  it("不再渲染顶栏（标题下沉到页面 PageHeader）", async () => {
    signIn()
    const wrapper = mountShell()
    await nextTick()
    expect(wrapper.find("header.topbar").exists()).toBe(false)
    expect(wrapper.find(".topbar-title").exists()).toBe(false)
    wrapper.unmount()
  })

  it("分组标题可折叠：点「社区与内容」收起，再点展开", async () => {
    signIn()
    const wrapper = mountShell()
    await nextTick()
    expect(wrapper.text()).toContain("文化天地")
    const group = wrapper.get('[data-testid="nav-group-community"]')
    expect(group.attributes("aria-expanded")).toBe("true")
    await group.trigger("click")
    expect(group.attributes("aria-expanded")).toBe("false")
    expect(wrapper.text()).not.toContain("文化天地")
    await group.trigger("click")
    expect(group.attributes("aria-expanded")).toBe("true")
    expect(wrapper.text()).toContain("文化天地")
    wrapper.unmount()
  })

  it("折叠态只剩 logo；点 logo 浮出工具条，点「展开」恢复导航", async () => {
    signIn()
    const wrapper = mountShell()
    await nextTick()
    expect(wrapper.find('nav[aria-label="主导航"]').exists()).toBe(true)

    await wrapper.get('[data-testid="sidebar-collapse"]').trigger("click")
    expect(wrapper.find('nav[aria-label="主导航"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="sidebar-brand"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="sidebar-logo"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="sidebar-toolbar"]').exists()).toBe(false)

    await wrapper.get('[data-testid="sidebar-logo"]').trigger("click")
    expect(wrapper.find('[data-testid="sidebar-toolbar"]').exists()).toBe(true)

    await wrapper.get('[data-testid="sidebar-expand"]').trigger("click")
    expect(wrapper.find('nav[aria-label="主导航"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="sidebar-logo"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("折叠时未读总数以红点叠在 logo 上；没有未读不显示", async () => {
    signIn()
    const wrapper = mountShell()
    await nextTick()
    await wrapper.get('[data-testid="sidebar-collapse"]').trigger("click")
    expect(wrapper.find('[data-testid="sidebar-logo-dot"]').exists()).toBe(false)
    wrapper.unmount()

    setActivePinia(createPinia())
    unreadState.total.value = 7
    signIn()
    const withUnread = mountShell()
    await nextTick()
    await withUnread.get('[data-testid="sidebar-collapse"]').trigger("click")
    const dot = withUnread.get('[data-testid="sidebar-logo-dot"]')
    expect(dot.attributes("title")).toContain("7 条未读")
    withUnread.unmount()
  })
})

describe("壳：底部账号区（PR1）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    unreadState.total.value = 0
  })

  it("头像 + 昵称 +「…」；菜单三项：我的资料 / 切换主题 / 退出登录", async () => {
    signIn()
    const wrapper = mountShell()
    await nextTick()
    expect(wrapper.text()).toContain("张三")
    expect(wrapper.find('[data-testid="account-menu"]').exists()).toBe(false)

    await wrapper.get('[data-testid="account-trigger"]').trigger("click")
    const menu = wrapper.get('[data-testid="account-menu"]')
    expect(menu.text()).toContain("我的资料")
    expect(menu.text()).toContain("切换主题")
    expect(menu.text()).toContain("退出登录")
    expect(wrapper.get('[data-testid="account-profile"]').attributes("href")).toBe("/me/profile")
    wrapper.unmount()
  })

  it("「退出登录」走 auth.logout 并回登录页", async () => {
    server.use(http.delete("/api/auth/session", () => new HttpResponse(null, { status: 204 })))
    signIn()
    const router = buildRouter()
    const wrapper = mountShell(router)
    await nextTick()

    await wrapper.get('[data-testid="account-trigger"]').trigger("click")
    await wrapper.get('[data-testid="account-logout"]').trigger("click")
    await flushPromises()

    expect(useAuthStore().isLogin).toBe(false)
    expect(router.currentRoute.value.path).toBe("/login")
    wrapper.unmount()
  })

  it("游客也能切主题：菜单保留「登录 / 切换主题」", async () => {
    const wrapper = mountShell()
    await nextTick()
    await wrapper.get('[data-testid="account-trigger"]').trigger("click")
    expect(wrapper.get('[data-testid="account-login"]').text()).toContain("登录")
    expect(wrapper.get('[data-testid="account-theme"]').text()).toContain("切换主题")
    expect(wrapper.find('[data-testid="account-logout"]').exists()).toBe(false)
    wrapper.unmount()
  })
})
