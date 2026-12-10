/**
 * W4-10：任务表单（新建校验 / 力扣禁选 / 粘贴 ≤20 行 / 成功创建）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import TaskFormPage from "@/pages/tasks/TaskFormPage.vue"
import { TASK_SESSION_USER_ID, tasksPage } from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"

const routerState = vi.hoisted(() => ({
  push: vi.fn(),
}))

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRoute: () => ({ params: {} }),
    useRouter: () => ({
      push: routerState.push,
      replace: vi.fn(),
      currentRoute: { value: { name: "TaskNew" } },
    }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const mountPage = () =>
  mount(TaskFormPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { template: "<a><slot /></a>" },
      },
    },
  })

const seed = (): void => {
  const auth = useAuthStore()
  auth.setSession({
    user: {
      id: TASK_SESSION_USER_ID,
      username: "dev_user",
      name: "开发用户",
      role: "STUDENT",
      student_id: null,
      avatar_url: "",
    },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

const fillTitle = async (wrapper: ReturnType<typeof mountPage>, value: string) => {
  await wrapper.find('[data-testid="task-title"]').setValue(value)
}

describe("任务表单（W4-10）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    routerState.push.mockClear()
  })

  it("校验：标题为空/没有题项时就地拦截，不发 POST", async () => {
    seed()
    let posts = 0
    server.use(
      http.post("/api/tasks", () => {
        posts += 1
        return HttpResponse.json({ ...tasksPage().items?.[0], id: "new" }, { status: 201 })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="task-title"]').exists()).toBe(true))
    await wrapper.find('[data-testid="task-save"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain("请先修正表单中的校验问题再保存"))
    expect(wrapper.text()).toContain("任务标题不能为空")
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(posts).toBe(0)
    wrapper.unmount()
  })

  it("指定题平台：只提供 5 个白名单平台，力扣不在选项里", async () => {
    seed()
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="task-title"]').exists()).toBe(true))
    await wrapper.find('[data-testid="task-add-problem"]').trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="item-platform-0"]').exists()).toBe(true),
    )
    const options = wrapper
      .findAll('[data-testid="item-platform-0"] option')
      .map((option) => option.text())
    expect(options).toHaveLength(5)
    expect(options.join("|")).not.toContain("力扣")
    expect(options.join("|")).toContain("洛谷")
    wrapper.unmount()
  })

  it("粘贴解析：超过 20 行拦截且不发请求", async () => {
    seed()
    let resolves = 0
    server.use(
      http.post("/api/problems/resolve", () => {
        resolves += 1
        return HttpResponse.json({ items: [] })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="task-title"]').exists()).toBe(true))
    const lines = Array.from(
      { length: 21 },
      (_, i) => "https://codeforces.com/problemset/problem/1/" + i,
    )
    await wrapper.find('[data-testid="paste-input"]').setValue(lines.join("\n"))
    await wrapper.find('[data-testid="paste-parse"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain("一次最多解析 20 行"))
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(resolves).toBe(0)
    wrapper.unmount()
  })

  it("成功：默认给自己 + 计题数，POST 后跳转新任务详情", async () => {
    seed()
    let body: Record<string, unknown> | null = null
    server.use(
      http.post("/api/tasks", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(
          { ...tasksPage().items?.[0], id: "01930000-0000-7000-8000-000000001299" },
          { status: 201, headers: { Location: "/api/tasks/01930000-0000-7000-8000-000000001299" } },
        )
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="task-title"]').exists()).toBe(true))
    await vi.waitFor(() => {
      const self = wrapper.find('[data-testid="target-self"]')
      expect(self.exists()).toBe(true)
      expect((self.element as HTMLInputElement).checked).toBe(true)
    })
    await fillTitle(wrapper, "第 13 周训练任务")
    await wrapper.find('[data-testid="task-add-count"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.find('[data-testid="item-count-0"]').exists()).toBe(true))
    await wrapper.find('[data-testid="task-save"]').trigger("click")
    await vi.waitFor(() => expect(body).not.toBeNull())
    expect(body).toMatchObject({
      title: "第 13 周训练任务",
      targets: [{ type: "USER", target_id: TASK_SESSION_USER_ID }],
      items: [{ type: "COUNT", sort: 0, target_count: 10 }],
    })
    expect(typeof (body as Record<string, unknown>).start_at).toBe("string")
    expect(typeof (body as Record<string, unknown>).due_at).toBe("string")
    await vi.waitFor(() =>
      expect(routerState.push).toHaveBeenCalledWith("/tasks/01930000-0000-7000-8000-000000001299"),
    )
    wrapper.unmount()
  })
})
