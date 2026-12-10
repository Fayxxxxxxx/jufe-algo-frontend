/**
 * 用户主页（P06）：私信入口可见性（自己 / 他人 / 教师）与 ?peer= 跳转。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import UserProfilePage from "@/pages/user-profile/UserProfilePage.vue"
import { CLASS_STATS, HEATMAP, USER_DETAIL, USER_STATISTICS } from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"

const routerState = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  params: { id: "01930000-0000-7000-8000-000000000101" },
}))

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({ push: routerState.push, replace: routerState.replace }),
    useRoute: () => ({ params: routerState.params, query: {} }),
    RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
  }
})

const stubs = {
  "font-awesome-icon": true,
  AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
  RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
}

const mountPage = () => mount(UserProfilePage, { attachTo: document.body, global: { stubs } })

const signIn = (role: "STUDENT" | "ASSISTANT" | "TEACHER" | "ADMIN", id: string): void => {
  useAuthStore().setSession({
    user: { id, username: "u", name: "用户", role, student_id: null, avatar_url: "" },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

const userHandlers = () => [
  http.get("/api/users/:id", () => HttpResponse.json(USER_DETAIL)),
  http.get("/api/users/:id/statistics", () => HttpResponse.json(USER_STATISTICS)),
  http.get("/api/users/:id/statistics/heatmap", () => HttpResponse.json(HEATMAP)),
  http.get("/api/classes/:id/statistics", () => HttpResponse.json(CLASS_STATS)),
]

const waitForProfile = async (wrapper: ReturnType<typeof mountPage>): Promise<void> => {
  await vi.waitFor(() =>
    expect(wrapper.get('[data-testid="crumb-current"]').text()).toContain("张三"),
  )
}

describe("他人主页：发私信入口", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    routerState.params = { id: USER_DETAIL.id }
    routerState.push.mockClear()
  })

  it("看他人：显示「发私信」，点击按 ?peer=<userId> 直达会话", async () => {
    signIn("STUDENT", "01930000-0000-7000-8000-000000000102")
    server.use(...userHandlers())
    const wrapper = mountPage()
    await waitForProfile(wrapper)
    const button = wrapper.find('[data-testid="send-message"]')
    expect(button.exists()).toBe(true)
    expect(button.text()).toBe("发私信")
    await button.trigger("click")
    expect(routerState.push).toHaveBeenCalledWith({
      path: "/messages",
      query: { peer: USER_DETAIL.id },
    })
    wrapper.unmount()
  })

  it("看自己：不显示「发私信」", async () => {
    signIn("STUDENT", USER_DETAIL.id)
    server.use(...userHandlers())
    const wrapper = mountPage()
    await waitForProfile(wrapper)
    expect(wrapper.find('[data-testid="send-message"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("教师看他人主页：入口与本人口径一致（只有「对自己不显示」）", async () => {
    signIn("TEACHER", "01930000-0000-7000-8000-000000000901")
    server.use(...userHandlers())
    const wrapper = mountPage()
    await waitForProfile(wrapper)
    expect(wrapper.find('[data-testid="send-message"]').exists()).toBe(true)
    wrapper.unmount()
  })
})
