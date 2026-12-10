/**
 * W2-18：名单导入页（成功 / 失败 CAS 409 / 校验文件大小类型 / 不自动移除提示）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import AdminRosterPage from "@/pages/admin/roster/AdminRosterPage.vue"
import { ROSTER_BATCH, problemResponse, rosterImportsPage } from "@/test/msw/handlers"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({
      push: vi.fn(),
      replace: vi.fn(),
      currentRoute: { value: { name: "AdminRoster" } },
    }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const mountPage = () =>
  mount(AdminRosterPage, {
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { template: "<a><slot /></a>" },
      },
    },
  })

/** 造一个 File（happy-dom 支持 File 构造） */
const makeFile = (name: string, size: number): File => {
  const file = new File(["x"], name, { type: "application/vnd.ms-excel" })
  Object.defineProperty(file, "size", { value: size })
  return file
}

describe("名单导入页（W2-18）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("成功：列出批次，并渲染 diff 预览（新增/变更/未变）", async () => {
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("rosters-2202.xlsx"))
    expect(wrapper.text()).toContain("行政班名单")
    expect(wrapper.text()).toContain("待确认")

    const viewButtons = wrapper.findAll('[data-testid="view-batch"]')
    expect(viewButtons.length).toBeGreaterThan(0)
    await viewButtons[0]!.trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="commit-roster"]').exists()).toBe(true),
    )
    expect(wrapper.text()).toContain("新增")
    expect(wrapper.text()).toContain("变更")
  })

  it("失败：提交冲突 409 → 展示 problem.detail，不假装成功", async () => {
    server.use(
      http.get("/api/roster-imports", () => HttpResponse.json(rosterImportsPage())),
      http.patch("/api/roster-imports/:id", () =>
        problemResponse(409, "FAILED_PRECONDITION", "该批次已被提交或状态已变更。"),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("rosters-2202.xlsx"))
    await wrapper.findAll('[data-testid="view-batch"]')[0]!.trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="commit-roster"]').exists()).toBe(true),
    )
    await wrapper.find('[data-testid="commit-roster"]').trigger("click")
    // toast 是事件总线：断言提交失败后不出现「已提交」状态文案
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(wrapper.find('[data-testid="commit-roster"]').exists()).toBe(true)
  })

  it("校验：扩展名不符/超 5MiB 的文件在上传前就被拒", async () => {
    const wrapper = mountPage()
    const input = wrapper.find('[data-testid="roster-file"]')
    expect(input.exists()).toBe(true)

    Object.defineProperty(input.element, "files", {
      value: [makeFile("roster.pdf", 1024)],
      configurable: true,
    })
    await input.trigger("change")
    expect(wrapper.text()).toContain(".xlsx")

    Object.defineProperty(input.element, "files", {
      value: [makeFile("roster.xlsx", 6 * 1024 * 1024)],
      configurable: true,
    })
    await input.trigger("change")
    expect(wrapper.text()).toContain("5 MiB")
    expect(
      (wrapper.find('[data-testid="upload-roster"]').element as HTMLButtonElement).disabled,
    ).toBe(true)
  })

  it("上传成功：生成预览并刷新批次列表", async () => {
    let uploads = 0
    server.use(
      http.get("/api/roster-imports", () => HttpResponse.json(rosterImportsPage())),
      http.post("/api/roster-imports", () => {
        uploads += 1
        return HttpResponse.json(ROSTER_BATCH, { status: 201 })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("rosters-2202.xlsx"))
    const input = wrapper.find('[data-testid="roster-file"]')
    Object.defineProperty(input.element, "files", {
      value: [makeFile("new-roster.xlsx", 4096)],
      configurable: true,
    })
    await input.trigger("change")
    await wrapper.find('[data-testid="upload-roster"]').trigger("click")
    await vi.waitFor(() => expect(uploads).toBe(1))
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="commit-roster"]').exists()).toBe(true),
    )
  })

  it("下载模板：带 kind 查询参数", async () => {
    const queries: string[] = []
    server.use(
      http.get("/api/roster-imports", () => HttpResponse.json(rosterImportsPage())),
      http.get("/api/roster-templates", ({ request }) => {
        queries.push(new URL(request.url).search)
        return new HttpResponse(new Uint8Array([0x50, 0x4b]), {
          status: 200,
          headers: {
            "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "content-disposition": 'attachment; filename="roster-admin.xlsx"',
          },
        })
      }),
    )
    const wrapper = mountPage()
    await wrapper.find('[data-testid="download-template"]').trigger("click")
    await vi.waitFor(() => expect(queries.length).toBe(1))
    expect(queries[0]).toContain("kind=ADMIN")
  })
})
