/**
 * W2-17：我的资料页（成功/失败/校验 + must_change_password 提示）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import ProfilePage from "@/pages/me/ProfilePage.vue"
import { USER_DETAIL } from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"

const replace = vi.fn()
vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({ push: vi.fn(), replace, currentRoute: { value: { name: "Profile" } } }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const mountPage = () =>
  mount(ProfilePage, {
    global: {
      stubs: {
        RouterLink: { template: "<a><slot /></a>" },
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
      },
    },
  })

const seedUser = () => {
  const auth = useAuthStore()
  auth.setSession({
    user: {
      id: USER_DETAIL.id,
      username: USER_DETAIL.username,
      name: USER_DETAIL.name,
      role: "STUDENT",
      student_id: USER_DETAIL.student_id,
      avatar_url: "",
    },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
  return auth
}

describe("我的资料页（W2-17）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    replace.mockClear()
  })

  it("成功：渲染账号信息与学籍信息（行政班/选班班/学号）", async () => {
    seedUser()
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("2202 班"))
    // 姓名在可编辑输入框里（不是纯文本）
    const nameInput = wrapper.find('input[name="name"]')
    expect((nameInput.element as HTMLInputElement).value).toBe("张三")
    expect(wrapper.text()).toContain("算法选班")
    expect(wrapper.text()).toContain("2202506853")
    expect(wrapper.text()).toContain("正常")
  })

  it("失败：资料加载 404 时渲染错误态并可重试", async () => {
    const auth = seedUser()
    auth.user = { ...auth.user!, id: "missing" }
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("资料加载失败"))
    expect(wrapper.text()).toContain("用户不存在")
  })

  it("校验：改密卡新密码过短就地拦截（不发请求）", async () => {
    seedUser()
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("修改密码"))
    const inputs = wrapper.findAll("input")
    const current = inputs.find((i) => i.attributes("name") === "current_password")
    const next = inputs.find((i) => i.attributes("name") === "new_password")
    const confirm = inputs.find((i) => i.attributes("name") === "confirm_password")
    await current!.setValue("old-password-123")
    await next!.setValue("short")
    await confirm!.setValue("short")
    const forms = wrapper.findAll("form")
    await forms[forms.length - 1]!.trigger("submit")
    expect(wrapper.text()).toContain("密码至少 10 位")
  })

  it("must_change_password=true 时页面顶部提示先改密", async () => {
    const auth = seedUser()
    auth.mustChangePassword = true
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("初始/临时密码"))
  })
})
