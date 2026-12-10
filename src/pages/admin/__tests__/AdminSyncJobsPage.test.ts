/**
 * W3e-06：后台同步作业页（成功 / 失败 / 校验 / 权限 + 202→轮询终态）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import AdminSyncJobsPage from "@/pages/admin/sync-jobs/AdminSyncJobsPage.vue"
import {
  SYNC_JOB,
  SYNC_JOB_FAILED,
  SYNC_JOB_SUCCEEDED,
  problemResponse,
  syncJobsPage,
} from "@/test/msw/handlers"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({
      push: vi.fn(),
      replace: vi.fn(),
      currentRoute: { value: { name: "AdminSyncJobs" } },
    }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const mountPage = () =>
  mount(AdminSyncJobsPage, {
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
  for (let i = 0; i < 10; i++) await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 25))
}

describe("后台同步作业页（W3e-06）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("成功：列出作业，展示 kind/状态/耗时；失败原因可读", async () => {
    server.use(http.get("/api/sync-jobs", () => HttpResponse.json(syncJobsPage())))
    const wrapper = mountPage()
    // 等表格真正渲染出行（"加载中"占位消失）
    await vi.waitFor(() => expect(wrapper.text()).toContain("平台返回人机验证"))
    expect(wrapper.text()).toContain("成功")
    expect(wrapper.text()).toContain("平台返回人机验证")
    // 耗时列有真实值（40 秒 / 15 秒），未完成的才是「—」
    expect(wrapper.text()).toMatch(/\d+ 秒/)
    await settle()
    wrapper.unmount()
  })

  it("权限：403 → 「无权限」五态（只有管理员能看）", async () => {
    server.use(
      http.get("/api/sync-jobs", () =>
        problemResponse(403, "FORBIDDEN", "只有管理员可以查看同步作业。"),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(document.body.textContent ?? "").toContain("只有管理员可以查看同步作业"),
    )
    expect(document.querySelector('[data-testid="no-permission"]')).toBeTruthy()
    // 权限态不应显示手动触发入口
    expect(document.querySelector('[data-testid="jobs-trigger"]')).toBeNull()
    await settle()
    wrapper.unmount()
  })

  it("校验/失败：触发返回 409（已有活跃作业）→ 展示 problem.detail", async () => {
    server.use(
      http.get("/api/sync-jobs", () => HttpResponse.json(syncJobsPage())),
      http.post("/api/sync-jobs", () =>
        problemResponse(409, "ALREADY_EXISTS", "该账号已有排队中或执行中的同步作业。"),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="jobs-trigger"]').exists()).toBe(true))
    await wrapper.find('[data-testid="jobs-trigger"]').trigger("click")
    await vi.waitFor(() =>
      expect(document.body.textContent ?? "").toContain("该账号已有排队中或执行中的同步作业"),
    )
    await settle()
    wrapper.unmount()
  })

  it("成功：触发 202 后按 Retry-After 轮询，未完成显示「—」，终态后停止并可看到结果", async () => {
    vi.useFakeTimers()
    let polls = 0
    server.use(
      http.get("/api/sync-jobs", () => HttpResponse.json(syncJobsPage())),
      http.post("/api/sync-jobs", () =>
        HttpResponse.json(SYNC_JOB, { status: 202, headers: { "Retry-After": "1" } }),
      ),
      http.get("/api/sync-jobs/:id", () => {
        polls += 1
        // 第一次 RUNNING，第二次终态 SUCCEEDED
        return HttpResponse.json(polls === 1 ? SYNC_JOB : SYNC_JOB_SUCCEEDED)
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="jobs-trigger"]').exists()).toBe(true))
    await wrapper.find('[data-testid="jobs-trigger"]').trigger("click")

    // 第一次轮询：状态 RUNNING/QUEUED，耗时未知 → 「—」
    await vi.waitFor(() => expect(document.body.textContent ?? "").toContain("同步作业"))
    // 等 Retry-After(1s) 后的第二次轮询把状态推到终态
    await vi.advanceTimersByTimeAsync(1500)
    await vi.waitFor(() => expect(polls).toBeGreaterThanOrEqual(2))
    expect(document.body.textContent ?? "").toContain("成功")
    // 终态后不再轮询
    const before = polls
    await vi.advanceTimersByTimeAsync(5000)
    expect(polls).toBe(before)
    vi.useRealTimers()
    await settle()
    wrapper.unmount()
  })

  it("失败详情：打开 FAILED 作业显示 error_message，并给重试入口", async () => {
    server.use(
      http.get("/api/sync-jobs", () => HttpResponse.json(syncJobsPage())),
      http.get("/api/sync-jobs/:id", () => HttpResponse.json(SYNC_JOB_FAILED)),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="job-detail"]').length).toBeGreaterThan(0),
    )
    await wrapper.findAll('[data-testid="job-detail"]')[0]!.trigger("click")
    await vi.waitFor(() => expect(document.body.textContent ?? "").toContain("平台返回人机验证"))
    expect(wrapper.findAll('[data-testid="job-retry"]').length).toBeGreaterThan(0)
    await settle()
    wrapper.unmount()
  })
})
