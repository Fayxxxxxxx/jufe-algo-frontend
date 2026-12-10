/**
 * W5-10：私信（空态 / 标已读清未读 / 发送成功回填 / 发送失败草稿回滚 / 不能给自己发 / ?peer= 直达）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { SESSION_PAYLOAD, problemResponse } from "@/test/msw/handlers"
import MessagesPage from "@/pages/content/messages/MessagesPage.vue"
import { useAuthStore } from "@/shared/stores/auth"
import {
  CONVERSATION_UNREAD,
  MESSAGE_FROM_PEER,
  MESSAGE_FROM_SELF,
  PEER_USER_ID,
  SELF_USER_ID,
  conversationsPage,
  messagesPage,
} from "./fixtures"

let routeQuery: Record<string, string> = {}

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({
      push: vi.fn(),
      replace: vi.fn(),
      currentRoute: { value: { name: "Messages" } },
    }),
    useRoute: () => ({ params: {}, query: routeQuery }),
    RouterLink: { template: '<a :href="to"><slot /></a>', props: ["to"] },
  }
})

const mountPage = () =>
  mount(MessagesPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { template: '<a :href="to"><slot /></a>', props: ["to"] },
      },
    },
  })

const seed = (): void => {
  const auth = useAuthStore()
  auth.setSession({
    user: { ...SESSION_PAYLOAD.user, id: SELF_USER_ID, role: "STUDENT" },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

const settle = async (): Promise<void> => {
  for (let i = 0; i < 8; i++) await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 20))
}

const convSelector = '[data-testid="conv-' + CONVERSATION_UNREAD.id + '"]'
const unreadSelector = '[data-testid="conv-unread-' + CONVERSATION_UNREAD.id + '"]'

const openFirstConversation = async (wrapper: ReturnType<typeof mountPage>): Promise<void> => {
  await vi.waitFor(() => expect(wrapper.findAll(convSelector).length).toBe(1))
  await wrapper.find(convSelector).trigger("click")
  await vi.waitFor(() => expect(wrapper.text()).toContain(MESSAGE_FROM_PEER.body))
}

describe("私信（W5-10）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    routeQuery = {}
    seed()
  })

  it("空态：没有会话时给 EmptyState，右侧提示选择会话", async () => {
    server.use(http.get("/api/conversations", () => HttpResponse.json(conversationsPage([], null))))
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="messages-empty"]').exists()).toBe(true),
    )
    await settle()
    wrapper.unmount()
  })

  it("会话 404：消息流给空态文案（不是错误条），可返回会话列表", async () => {
    server.use(
      http.get("/api/conversations", () => HttpResponse.json(conversationsPage())),
      http.get("/api/conversations/:id/messages", () =>
        problemResponse(404, "NOT_FOUND", "会话不存在。"),
      ),
      http.patch("/api/conversations/:id", () => HttpResponse.json({ unread_count: 0, read: 0 })),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.findAll(convSelector).length).toBe(1))
    await wrapper.find(convSelector).trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="thread-missing"]').exists()).toBe(true),
    )
    await wrapper.find('[data-testid="thread-missing-back"]').trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="thread-missing"]').exists()).toBe(false),
    )
    await settle()
    wrapper.unmount()
  })

  it("标已读：进入会话 PATCH 一次，未读徽标清零", async () => {
    const patched: string[] = []
    server.use(
      http.get("/api/conversations", () => HttpResponse.json(conversationsPage())),
      http.get("/api/conversations/:id/messages", () => HttpResponse.json(messagesPage())),
      http.patch("/api/conversations/:id", ({ params }) => {
        patched.push(String(params.id))
        return HttpResponse.json({ unread_count: 0, read: 2 })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find(unreadSelector).exists()).toBe(true))
    await openFirstConversation(wrapper)
    // markRead 在消息加载之后发起，等它真正完成再断言
    await vi.waitFor(() => expect(patched).toContain(CONVERSATION_UNREAD.id))
    await vi.waitFor(() => expect(wrapper.find(unreadSelector).exists()).toBe(false))
    await settle()
    wrapper.unmount()
  })

  it("发送成功：POST 正文正确，消息追加到消息流并清空输入框", async () => {
    let posted: Record<string, unknown> | null = null
    server.use(
      http.get("/api/conversations", () => HttpResponse.json(conversationsPage())),
      http.get("/api/conversations/:id/messages", () => HttpResponse.json(messagesPage())),
      http.patch("/api/conversations/:id", () => HttpResponse.json({ unread_count: 0, read: 2 })),
      http.post("/api/conversations/:id/messages", async ({ request }) => {
        posted = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(
          { ...MESSAGE_FROM_SELF, body: String(posted?.body ?? "") },
          { status: 201 },
        )
      }),
    )
    const wrapper = mountPage()
    await openFirstConversation(wrapper)

    const input = wrapper.find('[data-testid="composer-input"]')
    await input.setValue("收到，晚上八点")
    await wrapper.find('[data-testid="send"]').trigger("click")

    await vi.waitFor(() => expect(wrapper.text()).toContain("收到，晚上八点"))
    expect(posted).toEqual({ body: "收到，晚上八点" })
    expect((input.element as HTMLTextAreaElement).value).toBe("")
    expect(wrapper.findAll('[data-testid="message-bubble"]')).toHaveLength(2)
    await settle()
    wrapper.unmount()
  })

  it("发送失败：错误条展示后端 detail，草稿回滚到输入框且不追加假消息", async () => {
    server.use(
      http.get("/api/conversations", () => HttpResponse.json(conversationsPage())),
      http.get("/api/conversations/:id/messages", () => HttpResponse.json(messagesPage())),
      http.patch("/api/conversations/:id", () => HttpResponse.json({ unread_count: 0, read: 2 })),
      http.post("/api/conversations/:id/messages", () =>
        problemResponse(500, "INTERNAL", "消息服务暂时不可用。"),
      ),
    )
    const wrapper = mountPage()
    await openFirstConversation(wrapper)

    const input = wrapper.find('[data-testid="composer-input"]')
    await input.setValue("这条消息会失败")
    await wrapper.find('[data-testid="send"]').trigger("click")

    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="send-error"]').text()).toContain("消息服务暂时不可用"),
    )
    // 回滚：草稿还在输入框里，消息流没有多出气泡
    expect((input.element as HTMLTextAreaElement).value).toBe("这条消息会失败")
    expect(wrapper.findAll('[data-testid="message-bubble"]')).toHaveLength(1)
    await settle()
    wrapper.unmount()
  })

  it("不能给自己发：?peer=自己 时提示且不发 POST /api/conversations", async () => {
    let creates = 0
    routeQuery = { peer: SELF_USER_ID }
    server.use(
      http.get("/api/conversations", () => HttpResponse.json(conversationsPage([], null))),
      http.post("/api/conversations", () => {
        creates += 1
        return HttpResponse.json(CONVERSATION_UNREAD, { status: 201 })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("不能给自己发私信"))
    expect(creates).toBe(0)
    await settle()
    wrapper.unmount()
  })

  it("?peer=他人：get-or-create 后直接打开该会话", async () => {
    let creates = 0
    routeQuery = { peer: PEER_USER_ID }
    server.use(
      http.get("/api/conversations", () => HttpResponse.json(conversationsPage([], null))),
      http.post("/api/conversations", () => {
        creates += 1
        return HttpResponse.json(CONVERSATION_UNREAD, { status: 201 })
      }),
      http.get("/api/conversations/:id/messages", () => HttpResponse.json(messagesPage())),
      http.patch("/api/conversations/:id", () => HttpResponse.json({ unread_count: 0, read: 2 })),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(creates).toBe(1))
    await vi.waitFor(() => expect(wrapper.text()).toContain(MESSAGE_FROM_PEER.body))
    expect(wrapper.text()).toContain("李四")
    await settle()
    wrapper.unmount()
  })
})
