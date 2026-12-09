/**
 * W3e-04：班级详情（成功 / 失败 / 权限 / null 语义）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import ClassDetailPage from "@/pages/class-detail/ClassDetailPage.vue"
import { ADMIN_CLASS, CLASS_STATS, problemResponse } from "@/test/msw/handlers"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRoute: () => ({ params: { id: "01930000-0000-7000-8000-000000000301" } }),
    useRouter: () => ({
      push: vi.fn(),
      replace: vi.fn(),
      currentRoute: { value: { name: "ClassDetail" } },
    }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const mountPage = () =>
  mount(ClassDetailPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { template: "<a><slot /></a>" },
      },
    },
  })

const settle = async (): Promise<void> => {
  for (let i = 0; i < 8; i++) await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 20))
}

describe("班级详情（W3e-04）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("成功：渲染汇总/成员榜/365 天日序列/本班团队 四段", async () => {
    server.use(
      http.get("/api/classes/:id/statistics", () => HttpResponse.json(CLASS_STATS)),
      http.get("/api/classes/:id", () => HttpResponse.json(ADMIN_CLASS)),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("2202 班"))
    expect(wrapper.text()).toContain("成员榜")
    expect(wrapper.text()).toContain("张三")
    expect(wrapper.text()).toContain("李四")
    expect(wrapper.text()).toContain("近 365 天每日 AC")
    expect(wrapper.text()).toContain("本班团队")
    expect(wrapper.text()).toContain("队 A")
    // 页头：末级面包屑即标题；旧 .sub 汇总副标题不再渲染
    expect(wrapper.find('[aria-current="page"]').text()).toContain("2202 班")
    expect(wrapper.find("p.sub").exists()).toBe(false)
    await settle()
    wrapper.unmount()
  })

  it("null 语义：力扣被排除时给出「仅生涯汇总」说明", async () => {
    server.use(
      http.get("/api/classes/:id/statistics", () => HttpResponse.json(CLASS_STATS)),
      http.get("/api/classes/:id", () => HttpResponse.json(ADMIN_CLASS)),
    )
    const wrapper = mountPage()
    // 等统计真正落地（卡头标题是静态的，不能用它判断加载完成）
    await vi.waitFor(() => expect(wrapper.text()).toContain("张三"))
    expect(wrapper.text()).toContain("仅生涯汇总")
    expect(wrapper.text()).toContain("力扣")
    await settle()
    wrapper.unmount()
  })

  it("权限：403 → 「无权限」五态", async () => {
    server.use(
      http.get("/api/classes/:id/statistics", () =>
        problemResponse(403, "FORBIDDEN", "无权查看该班级。"),
      ),
      http.get("/api/classes/:id", () => HttpResponse.json(ADMIN_CLASS)),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(document.body.textContent ?? "").toContain("无权查看该班级"))
    expect(document.body.textContent ?? "").toContain("没有访问权限")
    await settle()
    wrapper.unmount()
  })

  it("失败：统计 500 → 错误态 + 重试（标题仍可用）", async () => {
    server.use(
      http.get("/api/classes/:id/statistics", () =>
        problemResponse(500, "INTERNAL", "班级统计服务不可用"),
      ),
      http.get("/api/classes/:id", () => HttpResponse.json(ADMIN_CLASS)),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("班级统计服务不可用"))
    expect(wrapper.text()).toContain("重试")
    expect(wrapper.text()).toContain("2202 班")
    await settle()
    wrapper.unmount()
  })
})
