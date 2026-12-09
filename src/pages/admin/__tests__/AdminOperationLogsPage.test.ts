/**
 * W5 ADM/OPS：后台「操作日志」页（成功 / 行点击详情 / 空 detail / 筛选入参 / 游标 / 403 / 空态）。
 */
import { describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import AdminOperationLogsPage from "@/pages/admin/operation-logs/AdminOperationLogsPage.vue"
import { problemResponse } from "@/test/msw/handlers"

const ADMIN_LOG = {
  id: "01930000-0000-7000-8000-000000000a01",
  actor_id: "01930000-0000-7000-8000-000000000001",
  actor_name: "李老师",
  actor_role: "ADMIN",
  action: "admin.class.create",
  target_type: "class",
  target_id: "01930000-0000-7000-8000-000000000301",
  detail: { class_name: "2202 班", member_count: 2 },
  request_id: "trace-abc123",
  created_at: "2026-12-08T10:00:00Z",
}

const SYSTEM_LOG = {
  id: "01930000-0000-7000-8000-000000000a02",
  actor_id: null,
  actor_name: "",
  actor_role: null,
  action: "export.job.cleanup",
  target_type: "export_job",
  target_id: null,
  detail: {},
  request_id: null,
  created_at: "2026-12-08T09:30:00Z",
}

const logsPage = (items: unknown[] = [ADMIN_LOG, SYSTEM_LOG], next: string | null = null) => ({
  items,
  self: "/api/operation-logs?limit=20",
  first: "/api/operation-logs?limit=20",
  prev: null,
  next,
  last: "/api/operation-logs?limit=20",
})

const mountPage = () =>
  mount(AdminOperationLogsPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        RouterLink: { props: ["to"], template: '<a :href="to"><slot /></a>' },
      },
    },
  })

const flush = async (): Promise<void> => {
  for (let i = 0; i < 4; i++) await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 0))
}

describe("后台操作日志页（W5 ADM/OPS）", () => {
  it("成功：渲染时间/操作者/动作/目标/请求 ID，行点击打开详情抽屉", async () => {
    server.use(http.get("/api/operation-logs", () => HttpResponse.json(logsPage())))
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("admin.class.create"))

    // 时间按 Asia/Shanghai 显示到秒（10:00Z -> 18:00）
    expect(wrapper.text()).toContain("2026-12-08 18:00:00")
    expect(wrapper.text()).toContain("李老师")
    expect(wrapper.text()).toContain("管理员")
    expect(wrapper.text()).toContain("class · 01930000…")
    expect(wrapper.text()).toContain("trace-abc123")
    // 系统动作：无 actor_name/角色，target_id 与 request_id 为 null -> 显示「—」
    expect(wrapper.text()).toContain("export.job.cleanup")
    expect(wrapper.text()).toContain("系统")
    expect(wrapper.text()).toContain("—")

    const rows = wrapper.findAll('[data-testid="operation-log-row"]')
    expect(rows.length).toBe(2)
    await rows[0]!.trigger("click")

    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="log-detail"]')).toBeTruthy(),
    )
    const drawer = document.querySelector('[data-testid="log-detail"]') as HTMLElement
    expect(drawer.textContent ?? "").toContain("detail（后端已脱敏")
    expect(drawer.textContent ?? "").toContain("class_name")
    expect(drawer.textContent ?? "").toContain("2202 班")
    wrapper.unmount()
  })

  it("空 detail：详情抽屉里显示「—」而不是空块", async () => {
    server.use(http.get("/api/operation-logs", () => HttpResponse.json(logsPage())))
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("export.job.cleanup"))

    const rows = wrapper.findAll('[data-testid="operation-log-row"]')
    await rows[1]!.trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="log-detail-empty"]')).toBeTruthy(),
    )
    expect(document.querySelector('[data-testid="log-detail-empty"]')?.textContent?.trim()).toBe(
      "—",
    )
    wrapper.unmount()
  })

  it("筛选：actor_id/action/target_type/from/to 正确拼进请求 query", async () => {
    const seen: URL[] = []
    server.use(
      http.get("/api/operation-logs", ({ request }) => {
        seen.push(new URL(request.url))
        return HttpResponse.json(logsPage())
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(seen.length).toBeGreaterThan(0))

    await wrapper
      .find('[data-testid="filter-actor"]')
      .setValue("01930000-0000-7000-8000-000000000001")
    await wrapper.find('[data-testid="filter-action"]').setValue("admin.class.create")
    await wrapper.find('[data-testid="filter-target-type"]').setValue("class")
    await wrapper.find('[data-testid="filter-from"]').setValue("2026-12-01T08:00")
    await wrapper.find('[data-testid="filter-to"]').setValue("2026-12-09T08:00")

    const before = seen.length
    await wrapper.find('[data-testid="filters"]').trigger("submit")
    await vi.waitFor(() => expect(seen.length).toBeGreaterThan(before))

    const last = seen[seen.length - 1]!
    expect(last.searchParams.get("actor_id")).toBe("01930000-0000-7000-8000-000000000001")
    expect(last.searchParams.get("action")).toBe("admin.class.create")
    expect(last.searchParams.get("target_type")).toBe("class")
    expect(new Date(last.searchParams.get("from") ?? "").getTime()).toBe(
      new Date("2026-12-01T08:00").getTime(),
    )
    expect(new Date(last.searchParams.get("to") ?? "").getTime()).toBe(
      new Date("2026-12-09T08:00").getTime(),
    )
    wrapper.unmount()
  })

  it("筛选：from >= to 时前端就地拦截，不打请求", async () => {
    let gets = 0
    server.use(
      http.get("/api/operation-logs", () => {
        gets += 1
        return HttpResponse.json(logsPage())
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(gets).toBe(1))

    await wrapper.find('[data-testid="filter-from"]').setValue("2026-12-09T10:00")
    await wrapper.find('[data-testid="filter-to"]').setValue("2026-12-08T10:00")
    await wrapper.find('[data-testid="filters"]').trigger("submit")
    await flush()

    expect(wrapper.find('[data-testid="filter-error"]').text()).toContain(
      "起始时间必须早于结束时间",
    )
    expect(gets).toBe(1)
    wrapper.unmount()
  })

  it("游标：点「下一页」带上 next 链接里的 cursor", async () => {
    const seen: URL[] = []
    server.use(
      http.get("/api/operation-logs", ({ request }) => {
        const url = new URL(request.url)
        seen.push(url)
        return HttpResponse.json(
          logsPage(
            [ADMIN_LOG],
            url.searchParams.get("cursor") ? null : "/api/operation-logs?limit=20&cursor=page2",
          ),
        )
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("admin.class.create"))

    const nextButton = wrapper.findAll("button").find((btn) => btn.text().trim() === "下一页")
    expect(nextButton).toBeTruthy()
    await nextButton!.trigger("click")
    await vi.waitFor(() =>
      expect(seen.some((url) => url.searchParams.get("cursor") === "page2")).toBe(true),
    )
    wrapper.unmount()
  })

  it("空态：没有匹配的操作日志", async () => {
    server.use(http.get("/api/operation-logs", () => HttpResponse.json(logsPage([], null))))
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("没有匹配的操作日志"))
    expect(wrapper.findAll('[data-testid="operation-log-row"]').length).toBe(0)
    wrapper.unmount()
  })

  it("403：按「无权限」五态呈现（不静默回首页）", async () => {
    server.use(
      http.get("/api/operation-logs", () =>
        problemResponse(403, "FORBIDDEN", "只有管理员可以查看操作日志。"),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("只有管理员可以查看操作日志。"))
    expect(wrapper.text()).toContain("没有访问权限")
    wrapper.unmount()
  })
})
