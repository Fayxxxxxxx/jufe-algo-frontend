/**
 * W5-10：消息中心（未读优先 / 点开自动标已读 / staff 我发出的 Tab / 403 无权限）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { SESSION_PAYLOAD, problemResponse } from "@/test/msw/handlers"
import NotificationsPage from "@/pages/content/notifications/NotificationsPage.vue"
import { useAuthStore } from "@/shared/stores/auth"
import { BROADCAST_READ, BROADCAST_UNREAD, broadcastsPage } from "./fixtures"

const push = vi.fn()
vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({
      push,
      replace: vi.fn(),
      currentRoute: { value: { name: "Notifications" } },
    }),
    useRoute: () => ({ params: {}, query: {} }),
    RouterLink: { template: '<a :href="to"><slot /></a>', props: ["to"] },
  }
})

const mountPage = () =>
  mount(NotificationsPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { template: '<a :href="to"><slot /></a>', props: ["to"] },
      },
    },
  })

const seed = (role: "STUDENT" | "ASSISTANT" = "STUDENT"): void => {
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

describe("消息中心（W5-10）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    push.mockClear()
  })

  it("收到：未读优先展示；点开未读条目自动 PATCH 标已读并渲染 Markdown 全文", async () => {
    const marked: string[] = []
    server.use(
      http.get("/api/broadcasts", () => HttpResponse.json(broadcastsPage())),
      http.patch("/api/broadcasts/:id/read", ({ params }) => {
        marked.push(String(params.id))
        return HttpResponse.json({
          broadcast_id: String(params.id),
          read_at: "2026-12-08T05:00:00Z",
        })
      }),
    )
    seed("STUDENT")
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(BROADCAST_UNREAD.title))
    expect(wrapper.text()).toContain("未读 1 条")
    expect(wrapper.findAll('[data-testid="bc-unread"]').length).toBe(1)

    await wrapper.find('[data-testid="bc-' + BROADCAST_UNREAD.id + '"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain("周六下午两点"))
    await vi.waitFor(() => expect(marked).toEqual([BROADCAST_UNREAD.id]))
    await vi.waitFor(() => expect(wrapper.findAll('[data-testid="bc-unread"]').length).toBe(0))
    await settle()
    wrapper.unmount()
  })

  it("staff：切到「我发出的」带 scope=sent，非 staff 不显示该 Tab 与群发入口", async () => {
    const queries: string[] = []
    server.use(
      http.get("/api/broadcasts", ({ request }) => {
        const url = new URL(request.url)
        queries.push(url.searchParams.get("scope") ?? "received")
        const scope = url.searchParams.get("scope") ?? "received"
        if (scope === "sent") {
          return HttpResponse.json(broadcastsPage([{ ...BROADCAST_UNREAD, read_at: null }]))
        }
        return HttpResponse.json(broadcastsPage())
      }),
    )
    seed("ASSISTANT")
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="tab-sent"]').exists()).toBe(true))
    expect(wrapper.find('[data-testid="broadcast-compose"]').exists()).toBe(true)
    await wrapper.find('[data-testid="tab-sent"]').trigger("click")
    await vi.waitFor(() => expect(queries).toContain("sent"))
    expect(queries[0]).toBe("received")
    await settle()
    wrapper.unmount()

    seed("STUDENT")
    server.use(http.get("/api/broadcasts", () => HttpResponse.json(broadcastsPage())))
    const studentWrapper = mountPage()
    await vi.waitFor(() => expect(studentWrapper.text()).toContain(BROADCAST_UNREAD.title))
    expect(studentWrapper.find('[data-testid="tab-sent"]').exists()).toBe(false)
    expect(studentWrapper.find('[data-testid="broadcast-compose"]').exists()).toBe(false)
    await settle()
    studentWrapper.unmount()
  })

  it("空态：没有收到群发时给 EmptyState", async () => {
    server.use(http.get("/api/broadcasts", () => HttpResponse.json(broadcastsPage([], null))))
    seed("STUDENT")
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="notifications-empty"]').exists()).toBe(true),
    )
    await settle()
    wrapper.unmount()
  })

  it("403：无权限时走 NoPermission 五态（不静默）", async () => {
    server.use(
      http.get("/api/broadcasts", () =>
        problemResponse(403, "PERMISSION_DENIED", "只有 staff 可以查看该范围。"),
      ),
    )
    seed("STUDENT")
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="no-permission"]').exists()).toBe(true),
    )
    await settle()
    wrapper.unmount()
  })

  it("已读条目：展开不再调 PATCH，显示已读时间", async () => {
    let patches = 0
    server.use(
      http.get("/api/broadcasts", () => HttpResponse.json(broadcastsPage([BROADCAST_READ]))),
      http.patch("/api/broadcasts/:id/read", () => {
        patches += 1
        return HttpResponse.json({
          broadcast_id: BROADCAST_READ.id,
          read_at: "2026-12-07T02:00:00Z",
        })
      }),
    )
    seed("STUDENT")
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(BROADCAST_READ.title))
    await wrapper.find('[data-testid="bc-' + BROADCAST_READ.id + '"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain("已读于 2026-12-07 10:00"))
    expect(patches).toBe(0)
    await settle()
    wrapper.unmount()
  })
})
