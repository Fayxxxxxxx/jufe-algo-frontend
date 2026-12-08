/**
 * W5-11：导出弹窗（422 字段级提示 / Idempotency-Key 失败重试复用 / 班级目标 / 429）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { ADMIN_CLASS, classesPage, problemResponse } from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"
import ExportDialog from "../ExportDialog.vue"
import type { ExportJob } from "../api"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({
      push: vi.fn(),
      replace: vi.fn(),
      currentRoute: { value: { path: "/rank", name: "Rank" } },
    }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const createdJob: ExportJob = {
  id: "01930000-0000-7000-8000-0000000e0009",
  target_type: "USER",
  target_id: null,
  format: "CSV",
  package_format: "SINGLE_FILE",
  status: "QUEUED",
  rows: 0,
  students: 0,
  bytes: 0,
  error_code: null,
  created_at: "2026-12-08T03:00:00Z",
  finished_at: null,
  expires_at: null,
  downloadable: false,
}

const seed = (role: "STUDENT" | "ADMIN") => {
  const auth = useAuthStore()
  auth.setSession({
    user: {
      id: "01930000-0000-7000-8000-000000000001",
      username: "dev_user",
      name: "开发用户",
      role,
      student_id: null,
      avatar_url: "",
    },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

const mountDialog = () =>
  mount(ExportDialog, {
    props: { open: true },
    attachTo: document.body,
    global: { stubs: { "font-awesome-icon": true } },
  })

const submitButton = (): HTMLButtonElement =>
  document.querySelector('[data-testid="export-submit"]') as HTMLButtonElement

describe("导出弹窗（W5-11）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("422 目标非法：字段级提示，且请求体是 USER 本人导出", async () => {
    seed("STUDENT")
    let body: Record<string, unknown> | null = null
    server.use(
      http.post("/api/export-jobs", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return problemResponse(422, "UNPROCESSABLE", "导出目标不合法，需重新选择。")
      }),
    )
    const wrapper = mountDialog()
    await vi.waitFor(() => expect(submitButton()).toBeTruthy())
    submitButton().click()
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="target-error"]')?.textContent ?? "").toContain(
        "导出目标不合法",
      ),
    )
    expect(body).toMatchObject({ target_type: "USER", format: "CSV" })
    expect(body).not.toHaveProperty("target_id")
    wrapper.unmount()
  })

  it("Idempotency-Key：409 失败后重试复用同一个键；成功后触发 close/created", async () => {
    seed("STUDENT")
    const keys: string[] = []
    let calls = 0
    server.use(
      http.post("/api/export-jobs", ({ request }) => {
        keys.push(request.headers.get("idempotency-key") ?? "")
        calls += 1
        if (calls === 1) {
          return problemResponse(409, "FAILED_PRECONDITION", "已有进行中的导出任务，请等待其完成。")
        }
        return HttpResponse.json(createdJob, {
          status: 202,
          headers: { Location: "/api/export-jobs/" + createdJob.id, "Retry-After": "5" },
        })
      }),
    )
    const wrapper = mountDialog()
    await vi.waitFor(() => expect(submitButton()).toBeTruthy())
    submitButton().click()
    await vi.waitFor(() =>
      expect(document.body.textContent ?? "").toContain("已有进行中的导出任务"),
    )
    expect(document.querySelector('[data-testid="go-exports"]')).toBeTruthy()

    submitButton().click()
    await vi.waitFor(() => expect(wrapper.emitted("close")).toBeTruthy())
    expect(calls).toBe(2)
    expect(keys[0]).toBeTruthy()
    expect(keys[0]).toBe(keys[1])
    expect(keys[0]).toMatch(/^[A-Za-z0-9._:-]{8,128}$/)
    expect(wrapper.emitted("created")?.[0]?.[0]).toMatchObject({ id: createdJob.id })
    wrapper.unmount()
  })

  it("429：提示每小时限流并按 Retry-After 给出稍后再试时间", async () => {
    seed("STUDENT")
    server.use(
      http.post("/api/export-jobs", () =>
        HttpResponse.json(
          {
            type: "about:blank",
            title: "Rate limited",
            status: 429,
            detail: "导出请求过于频繁。",
            code: "RATE_LIMITED",
            trace_id: "trace-429",
          },
          {
            status: 429,
            headers: { "content-type": "application/problem+json", "retry-after": "120" },
          },
        ),
      ),
    )
    const wrapper = mountDialog()
    await vi.waitFor(() => expect(submitButton()).toBeTruthy())
    submitButton().click()
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="form-error"]')?.textContent ?? "").toContain(
        "本小时导出次数已达上限",
      ),
    )
    expect(document.querySelector('[data-testid="form-error"]')?.textContent ?? "").toContain("120")
    wrapper.unmount()
  })

  it("目标选项：团队/任务禁用并提示暂未开放；班级可下拉并提交 target_id", async () => {
    seed("ADMIN")
    let body: Record<string, unknown> | null = null
    server.use(
      http.get("/api/classes", () => HttpResponse.json(classesPage())),
      http.post("/api/export-jobs", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(
          { ...createdJob, target_type: "CLASS", target_id: ADMIN_CLASS.id },
          { status: 202, headers: { "Retry-After": "5" } },
        )
      }),
    )
    const wrapper = mountDialog()
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="export-target-type"]')).toBeTruthy(),
    )
    const targetSelect = document.querySelector(
      '[data-testid="export-target-type"]',
    ) as HTMLSelectElement
    const disabledValues = Array.from(targetSelect.options)
      .filter((option) => option.disabled)
      .map((option) => option.value)
    expect(disabledValues).toContain("TEAM")
    expect(disabledValues).toContain("TASK")
    expect(document.body.textContent ?? "").toContain("该目标暂未开放")

    targetSelect.value = "CLASS"
    targetSelect.dispatchEvent(new Event("change"))
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="export-class"]')?.textContent ?? "").toContain(
        "2202 班",
      ),
    )
    const classSelect = document.querySelector('[data-testid="export-class"]') as HTMLSelectElement
    classSelect.value = ADMIN_CLASS.id
    classSelect.dispatchEvent(new Event("change"))
    await vi.waitFor(() => expect(submitButton()).toBeTruthy())
    submitButton().click()
    await vi.waitFor(() => expect(wrapper.emitted("close")).toBeTruthy())
    expect(body).toMatchObject({ target_type: "CLASS", target_id: ADMIN_CLASS.id })
    expect(wrapper.emitted("created")?.[0]?.[0]).toMatchObject({ target_type: "CLASS" })
    wrapper.unmount()
  })
})
