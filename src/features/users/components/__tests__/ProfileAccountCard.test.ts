/**
 * W2-17：账号信息卡（保存成功 / 失败 / 校验 三类）。
 * PATCH /api/users/{id}；student_id 是拒改字段，卡里不出现输入。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import ProfileAccountCard from "../ProfileAccountCard.vue"
import { USER_DETAIL, problemResponse } from "@/test/msw/handlers"

const mountCard = (overrides: Record<string, unknown> = {}) =>
  mount(ProfileAccountCard, {
    props: { user: USER_DETAIL, email: null, ...overrides },
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button type="submit"><slot /></button>' },
      },
    },
  })

describe("账号信息卡（W2-17）", () => {
  it("成功：改姓名后 PATCH 成功并派发 saved（不改学号字段）", async () => {
    let patchBody: Record<string, unknown> | null = null
    server.use(
      http.patch("/api/users/:id", async ({ request }) => {
        patchBody = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({ ...USER_DETAIL, name: "新名字" })
      }),
    )
    const wrapper = mountCard()
    await wrapper.find('input[name="name"]').setValue("新名字")
    await wrapper.find("form").trigger("submit")
    await vi.waitFor(() => expect(wrapper.emitted("saved")).toHaveLength(1))
    expect(patchBody).toEqual({ name: "新名字" })
    expect(JSON.stringify(patchBody)).not.toContain("student_id")
  })

  it("失败：422（不可修改）时展示 problem.detail 且不派发 saved", async () => {
    server.use(
      http.patch("/api/users/:id", () =>
        problemResponse(422, "UNPROCESSABLE", "学号不可修改；如需纠正请删号重建。"),
      ),
    )
    const wrapper = mountCard()
    await wrapper.find('input[name="name"]').setValue("新名字")
    await wrapper.find("form").trigger("submit")
    await vi.waitFor(() => expect(wrapper.text()).toContain("学号不可修改"))
    expect(wrapper.emitted("saved")).toBeUndefined()
  })

  it("校验：姓名为空就地拦截，不发请求", async () => {
    const wrapper = mountCard()
    await wrapper.find('input[name="name"]').setValue("")
    await wrapper.find("form").trigger("submit")
    expect(wrapper.text()).toContain("姓名不能为空")
    expect(wrapper.emitted("saved")).toBeUndefined()
  })

  it("非管理员：邮箱按未公开展示且不可编辑（08 §0.1）", () => {
    const wrapper = mountCard({ email: null })
    const emailInput = wrapper.find('input[name="email"]')
    expect(emailInput.attributes("disabled")).toBeDefined()
    expect(wrapper.text()).toContain("仅管理员可见")
  })
})
