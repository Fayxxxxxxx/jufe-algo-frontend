/**
 * W5-10：发送群发（202 入队 + 轮询 scope=sent / 前端校验 / 429 提示 / 非 staff 无权限）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { SESSION_PAYLOAD, problemResponse } from "@/test/msw/handlers"
import BroadcastComposePage from "@/pages/content/broadcasts/BroadcastComposePage.vue"
import { useAuthStore } from "@/shared/stores/auth"
import { BROADCAST_CREATED, broadcastsPage } from "./fixtures"

const push = vi.fn()
vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({
      push,
      replace: vi.fn(),
      currentRoute: { value: { name: "BroadcastCompose" } },
    }),
    useRoute: () => ({ params: {}, query: {} }),
    RouterLink: { template: '<a :href="to"><slot /></a>', props: ["to"] },
  }
})

const mountPage = () =>
  mount(BroadcastComposePage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { template: '<a :href="to"><slot /></a>', props: ["to"] },
      },
    },
  })

const seed = (role: "STUDENT" | "ASSISTANT" = "ASSISTANT"): void => {
  const auth = useAuthStore()
  auth.setSession({
    user: { ...SESSION_PAYLOAD.user, role },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

const settle = async (): Promise<void> => {
  for (let i = 0; i < 8; i++) await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 20))
}

const fill = async (wrapper: ReturnType<typeof mountPage>, title: string, body: string) => {
  await wrapper.find('[data-testid="broadcast-title"]').setValue(title)
  await wrapper.find("textarea").setValue(body)
}

describe("发送群发（W5-10）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    push.mockClear()
  })

  it("202：展示「已进入发送队列」，并轮询 scope=sent 确认投递", async () => {
    const scopes: string[] = []
    let posted: Record<string, unknown> | null = null
    server.use(
      http.post("/api/broadcasts", async ({ request }) => {
        posted = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(BROADCAST_CREATED, {
          status: 202,
          headers: {
            Location: "/api/broadcasts/" + BROADCAST_CREATED.id,
            "Retry-After": "5",
          },
        })
      }),
      http.get("/api/broadcasts", ({ request }) => {
        scopes.push(new URL(request.url).searchParams.get("scope") ?? "received")
        return HttpResponse.json(broadcastsPage([{ ...BROADCAST_CREATED, read_at: null }]))
      }),
    )
    seed("ASSISTANT")
    const wrapper = mountPage()
    await fill(wrapper, "周末集训通知", "周日 9:00 开始")
    await wrapper.find('[data-testid="broadcast-submit"]').trigger("click")

    await vi.waitFor(() => expect(wrapper.text()).toContain("已进入发送队列"))
    expect(posted).toEqual({ title: "周末集训通知", body: "周日 9:00 开始" })
    await vi.waitFor(() => expect(wrapper.text()).toContain("已确认投递"))
    expect(scopes).toContain("sent")
    await settle()
    wrapper.unmount()
  })

  it("校验：标题/正文为空时不发请求，字段下给中文错误", async () => {
    let posts = 0
    server.use(
      http.post("/api/broadcasts", () => {
        posts += 1
        return HttpResponse.json(BROADCAST_CREATED, { status: 202 })
      }),
    )
    seed("ASSISTANT")
    const wrapper = mountPage()
    await wrapper.find('[data-testid="broadcast-submit"]').trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="title-error"]').text()).toContain("标题不能为空"),
    )
    expect(wrapper.find('[data-testid="body-error"]').text()).toContain("正文不能为空")
    expect(posts).toBe(0)
    await settle()
    wrapper.unmount()
  })

  it("429：限流提示展示在卡内，不进入排队态", async () => {
    server.use(
      http.post("/api/broadcasts", () =>
        problemResponse(429, "RATE_LIMITED", "操作太频繁，请稍后再试。"),
      ),
    )
    seed("ASSISTANT")
    const wrapper = mountPage()
    await fill(wrapper, "周末集训通知", "周日 9:00 开始")
    await wrapper.find('[data-testid="broadcast-submit"]').trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="compose-error"]').text()).toContain(
        "操作太频繁，请稍后再试",
      ),
    )
    expect(wrapper.find('[data-testid="queued"]').exists()).toBe(false)
    await settle()
    wrapper.unmount()
  })

  it("非 staff：直接走无权限五态，且不发请求", async () => {
    seed("STUDENT")
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="no-permission"]').exists()).toBe(true),
    )
    expect(wrapper.find('[data-testid="broadcast-submit"]').exists()).toBe(false)
    await settle()
    wrapper.unmount()
  })
})
