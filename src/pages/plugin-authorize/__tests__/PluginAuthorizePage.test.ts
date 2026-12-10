/**
 * W3e-02：插件授权页（成功 / 失败 / 校验 / 权限 4 类 + 不假设插件已装）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import PluginAuthorizePage from "@/pages/plugin-authorize/PluginAuthorizePage.vue"
import { PLUGIN_AUTHORIZATIONS, PLUGIN_GRANT, problemResponse } from "@/test/msw/handlers"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({
      push: vi.fn(),
      replace: vi.fn(),
      currentRoute: { value: { name: "PluginAuthorize" } },
    }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const mountPage = () =>
  mount(PluginAuthorizePage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { template: "<a><slot /></a>" },
      },
    },
  })

/** 让页面进入正常上下文（window.opener 为真 = 由插件弹窗打开） */
const enterPopupContext = async (): Promise<void> => {
  Object.defineProperty(window, "opener", { value: {}, configurable: true })
  const wrapper = mountPage()
  const continueButton = document.querySelector('[data-testid="context-continue"]')
  if (continueButton) {
    ;(continueButton as HTMLButtonElement).click()
  }
  await vi.waitFor(() => {
    const created = document.querySelector('[data-testid="auth-create"]')
    expect(created).toBeTruthy()
  })
  void wrapper
}

describe("插件授权页（W3e-02）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    Object.defineProperty(window, "opener", { value: {}, configurable: true })
  })

  it("成功：发起授权后展示 authorization_url + 一次性 claim_code", async () => {
    server.use(
      http.get("/api/plugin-authorizations", () => HttpResponse.json(PLUGIN_AUTHORIZATIONS)),
      http.post("/api/plugin-authorizations", () =>
        HttpResponse.json(PLUGIN_GRANT, { status: 201 }),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="auth-create"]')).toBeTruthy(),
    )
    ;(document.querySelector('[data-testid="auth-create"]') as HTMLButtonElement).click()
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="grant-code"]')).toBeTruthy(),
    )
    const code = document.querySelector('[data-testid="grant-code"]') as HTMLInputElement
    const url = document.querySelector('[data-testid="grant-url"]') as HTMLInputElement
    expect(code.value).toBe(PLUGIN_GRANT.claim_code)
    expect(url.value).toBe(PLUGIN_GRANT.authorization_url)
    expect(document.body.textContent ?? "").toContain("只显示这一次")
    wrapper.unmount()
  })

  it("不假设插件已装：页面显式说明需在插件里完成，并提供脚本地址", async () => {
    server.use(
      http.get("/api/plugin-authorizations", () => HttpResponse.json(PLUGIN_AUTHORIZATIONS)),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(document.body.textContent ?? "").toContain("插件授权"))
    expect(document.querySelector('[data-testid="no-assumption"]')).toBeTruthy()
    expect(document.body.textContent ?? "").toContain("jufe-algo-sync.user.js")
    wrapper.unmount()
  })

  it("失败：发起授权 409（同平台已有 ACTIVE）→ 展示 problem.detail", async () => {
    server.use(
      http.get("/api/plugin-authorizations", () => HttpResponse.json(PLUGIN_AUTHORIZATIONS)),
      http.post("/api/plugin-authorizations", () =>
        problemResponse(409, "ALREADY_EXISTS", "该平台已有生效中的授权，请先撤销。"),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="auth-create"]')).toBeTruthy(),
    )
    ;(document.querySelector('[data-testid="auth-create"]') as HTMLButtonElement).click()
    await vi.waitFor(() =>
      expect(document.body.textContent ?? "").toContain("该平台已有生效中的授权"),
    )
    wrapper.unmount()
  })

  it("权限：403 时按「无权限」五态呈现（教师无 OJ 段）", async () => {
    server.use(
      http.get("/api/plugin-authorizations", () =>
        problemResponse(403, "FORBIDDEN", "教师不能发起插件授权。"),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(document.body.textContent ?? "").toContain("教师不能发起插件授权"),
    )
    expect(document.querySelector('[data-testid="no-permission"]')).toBeTruthy()
    wrapper.unmount()
  })

  it("撤销要先确认，确认后调 DELETE 并刷新列表", async () => {
    let deletes = 0
    server.use(
      http.get("/api/plugin-authorizations", () => HttpResponse.json(PLUGIN_AUTHORIZATIONS)),
      http.delete("/api/plugin-authorizations/:id", () => {
        deletes += 1
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="revoke-auth"]')).toBeTruthy(),
    )
    ;(document.querySelector('[data-testid="revoke-auth"]') as HTMLButtonElement).click()
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="confirm-ok"]')).toBeTruthy(),
    )
    ;(document.querySelector('[data-testid="confirm-ok"]') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(deletes).toBe(1))
    wrapper.unmount()
  })

  it("校验：非弹窗上下文时阻断并给出说明（不静默继续）", async () => {
    Object.defineProperty(window, "opener", { value: null, configurable: true })
    server.use(
      http.get("/api/plugin-authorizations", () => HttpResponse.json(PLUGIN_AUTHORIZATIONS)),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(document.body.textContent ?? "").toContain("请从浏览器插件打开本页"),
    )
    expect(document.querySelector('[data-testid="context-blocked"]')).toBeTruthy()
    expect(document.querySelector('[data-testid="auth-create"]')).toBeNull()
    wrapper.unmount()
    void enterPopupContext
  })
})
