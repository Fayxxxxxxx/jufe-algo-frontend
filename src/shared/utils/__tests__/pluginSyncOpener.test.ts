import { describe, expect, it, vi } from "vitest"

import {
  buildPluginClaimMessage,
  buildPluginPkceMessage,
  postPluginMessagesToOpener,
  resolvePluginOpenerOriginsFromContext,
} from "../pluginSync"

describe("pluginSync 授权页 → 插件消息（I-172：发给 opener，不是本站）", () => {
  const verifier = "v".repeat(43)
  const claimCode = "c".repeat(20)

  it("PKCE 消息：类型与插件 auth.ts 一致，平台统一大写", () => {
    expect(buildPluginPkceMessage("LUOGU", verifier)).toEqual({
      type: "jufe-algo:plugin-pkce",
      platform: "LUOGU",
      code_verifier: verifier,
    })
    expect(buildPluginPkceMessage("QOJ", verifier).platform).toBe("QOJ")
  })

  it("领取码消息：仅在有 expires_at 时带该字段", () => {
    expect(buildPluginClaimMessage("LUOGU", claimCode)).toEqual({
      type: "jufe-algo:plugin-claim",
      platform: "LUOGU",
      claim_code: claimCode,
    })
    expect(buildPluginClaimMessage("QOJ", claimCode, "2026-12-09T00:02:00Z").expires_at).toBe(
      "2026-12-09T00:02:00Z",
    )
  })

  it("从页面上下文解析 targetOrigin：query.origin 优先，其次 referrer，最后平台候选", () => {
    const fromQuery = resolvePluginOpenerOriginsFromContext({
      search: "?origin=https%3A%2F%2Fwww.luogu.com.cn",
      referrer: "https://qoj.ac/submissions",
      platform: "LUOGU",
    })
    expect(fromQuery.source).toBe("query")
    expect(fromQuery.candidates).toEqual(["https://www.luogu.com.cn"])

    const fromReferrer = resolvePluginOpenerOriginsFromContext({
      search: "?origin=https%3A%2F%2Fevil.example",
      referrer: "https://qoj.ac/submissions",
      platform: "QOJ",
    })
    expect(fromReferrer.source).toBe("referrer")
    expect(fromReferrer.candidates).toEqual(["https://qoj.ac"])

    const fromCandidates = resolvePluginOpenerOriginsFromContext({ platform: "LUOGU" })
    expect(fromCandidates.source).toBe("candidates")
    expect(fromCandidates.candidates).toEqual(["https://www.luogu.com.cn", "https://luogu.com.cn"])
  })

  it("本站 origin 永远不会成为 targetOrigin（白名单外的一律忽略）", () => {
    const resolution = resolvePluginOpenerOriginsFromContext({
      search: "?origin=https%3A%2F%2F47.98.117.254",
      referrer: "https://47.98.117.254/plugin/authorize",
      platform: "LUOGU",
    })
    expect(resolution.candidates).toEqual(["https://www.luogu.com.cn", "https://luogu.com.cn"])
    expect(resolution.candidates).not.toContain("https://47.98.117.254")
  })

  it("批量投递：逐候选 origin 发送、去重、跳过白名单外/通配", () => {
    const postMessage = vi.fn()
    const target = { postMessage }
    const messages = [
      buildPluginPkceMessage("LUOGU", verifier),
      buildPluginClaimMessage("LUOGU", claimCode),
    ]
    const result = postPluginMessagesToOpener(target, messages, [
      "https://www.luogu.com.cn",
      "https://www.luogu.com.cn",
      "https://47.98.117.254",
      "*",
      "https://luogu.com.cn",
    ])
    expect(result.attemptedOrigins).toEqual(["https://www.luogu.com.cn", "https://luogu.com.cn"])
    expect(result.postedOrigins).toEqual(["https://www.luogu.com.cn", "https://luogu.com.cn"])
    expect(postMessage.mock.calls).toEqual([
      [messages[0], "https://www.luogu.com.cn"],
      [messages[1], "https://www.luogu.com.cn"],
      [messages[0], "https://luogu.com.cn"],
      [messages[1], "https://luogu.com.cn"],
    ])
  })

  it("没有 opener / 没有候选时不发送（不静默换成其他 origin）", () => {
    const postMessage = vi.fn()
    const messages = [buildPluginPkceMessage("LUOGU", verifier)]
    expect(postPluginMessagesToOpener(null, messages, ["https://www.luogu.com.cn"])).toEqual({
      attemptedOrigins: [],
      postedOrigins: [],
    })
    expect(postPluginMessagesToOpener({ postMessage }, messages, []).attemptedOrigins).toEqual([])
    expect(postMessage).not.toHaveBeenCalled()
  })
})
