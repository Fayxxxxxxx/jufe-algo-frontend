/**
 * W3e-02：插件授权页（弹窗精简态 / 手动兜底 / 领取成功 / 失败 / 权限）。
 * 只锁行为：是否存在手动兜底、领取码是否展示/隐藏，不锁 DOM 结构与文案措辞。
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

const setOpener = (value: unknown): void => {
  Object.defineProperty(window, "opener", { value, configurable: true })
}

const waitForSelector = async (selector: string): Promise<Element> => {
  let found: Element | null = null
  await vi.waitFor(() => {
    found = document.querySelector(selector)
    expect(found).toBeTruthy()
  })
  return found!
}

const clickAuthCreate = async (): Promise<void> => {
  const button = await waitForSelector('[data-testid="auth-create"]')
  ;(button as HTMLButtonElement).click()
}

const activeGrantList = () => ({
  items: [
    ...PLUGIN_AUTHORIZATIONS.items,
    {
      ...PLUGIN_AUTHORIZATIONS.items[0],
      id: PLUGIN_GRANT.id,
      platform: "LUOGU",
      status: "ACTIVE",
    },
  ],
})

describe("插件授权页（W3e-02）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    setOpener({ postMessage: vi.fn() })
  })

  it("插件弹窗：发起后进入等待态，默认不展示领取码；手动兜底可展开", async () => {
    server.use(
      http.get("/api/plugin-authorizations", () => HttpResponse.json(PLUGIN_AUTHORIZATIONS)),
      http.post("/api/plugin-authorizations", () =>
        HttpResponse.json(PLUGIN_GRANT, { status: 201 }),
      ),
    )
    const wrapper = mountPage()
    await clickAuthCreate()
    await waitForSelector('[data-testid="plugin-waiting"]')

    expect(document.querySelector('[data-testid="grant-code"]')).toBeNull()
    expect(document.body.textContent ?? "").not.toContain("本页不假设插件已安装")

    const toggle = await waitForSelector('[data-testid="fallback-toggle"]')
    ;(toggle as HTMLButtonElement).click()
    await waitForSelector('[data-testid="grant-code"]')
    const code = document.querySelector('[data-testid="grant-code"]') as HTMLInputElement
    expect(code.value).toBe(PLUGIN_GRANT.claim_code)
    wrapper.unmount()
  })

  it("非弹窗：不阻断，发起后直接展示手动兜底卡", async () => {
    setOpener(null)
    server.use(
      http.get("/api/plugin-authorizations", () => HttpResponse.json(PLUGIN_AUTHORIZATIONS)),
      http.post("/api/plugin-authorizations", () =>
        HttpResponse.json(PLUGIN_GRANT, { status: 201 }),
      ),
    )
    const wrapper = mountPage()
    await clickAuthCreate()
    await waitForSelector('[data-testid="grant-code"]')
    expect(document.querySelector('[data-testid="fallback-tips"]')).toBeTruthy()
    expect(document.querySelector('[data-testid="context-blocked"]')).toBeNull()
    expect(document.querySelector('[data-testid="plugin-waiting"]')).toBeNull()
    wrapper.unmount()
  })

  it("成功：插件领取后显示已生效，领取码与兜底卡都消失", async () => {
    server.use(
      http.get("/api/plugin-authorizations", () => HttpResponse.json(activeGrantList())),
      http.post("/api/plugin-authorizations", () =>
        HttpResponse.json(PLUGIN_GRANT, { status: 201 }),
      ),
    )
    const wrapper = mountPage()
    await clickAuthCreate()
    await waitForSelector('[data-testid="plugin-active"]')
    expect(document.querySelector('[data-testid="grant-code"]')).toBeNull()
    expect(document.querySelector('[data-testid="fallback-tips"]')).toBeNull()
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
    await clickAuthCreate()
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
    const revoke = await waitForSelector('[data-testid="revoke-auth"]')
    ;(revoke as HTMLButtonElement).click()
    const confirm = await waitForSelector('[data-testid="confirm-ok"]')
    ;(confirm as HTMLButtonElement).click()
    await vi.waitFor(() => expect(deletes).toBe(1))
    wrapper.unmount()
  })
})
