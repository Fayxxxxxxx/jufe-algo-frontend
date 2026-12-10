/**
 * 油猴更新检查：meta @version 解析、semver 比较、有更新/已最新/失败三分支。
 * 只锁行为（结果与下载地址），不锁面板文案。
 */
import { describe, expect, it, vi } from "vitest"
import {
  checkUserscriptUpdate,
  compareVersions,
  parseUserscriptMetaVersion,
} from "../../../../packages/userscript/src/update"

const META = [
  "// ==UserScript==",
  "// @name         JUFE Algo OJ 同步",
  "// @version      0.3.2",
  "// ==/UserScript==",
].join("\n")

const fetchReturning = (body: string, status = 200) =>
  vi.fn(async () => new Response(body, { status }))

const baseInput = (currentVersion: string, fetchImpl: ReturnType<typeof fetchReturning>) => ({
  currentVersion,
  metaUrl: "https://example.test/userscript/jufe-algo-sync.meta.js",
  downloadUrl: "https://example.test/userscript/jufe-algo-sync.user.js",
  fetchImpl,
  now: () => 1234567890,
})

describe("userscript 更新检查", () => {
  it("解析 meta 的 @version；缺失/非法返回 null", () => {
    expect(parseUserscriptMetaVersion(META)).toBe("0.3.2")
    expect(parseUserscriptMetaVersion("// @version 1.2.3")).toBe("1.2.3")
    expect(parseUserscriptMetaVersion("// @version 1.2")).toBeNull()
    expect(parseUserscriptMetaVersion("no version here")).toBeNull()
  })

  it("semver 三段比较", () => {
    expect(compareVersions("0.3.2", "0.3.1")).toBeGreaterThan(0)
    expect(compareVersions("0.3.2", "0.3.2")).toBe(0)
    expect(compareVersions("0.3.2", "0.10.0")).toBeLessThan(0)
    expect(compareVersions("1.0.0", "0.99.99")).toBeGreaterThan(0)
  })

  it("已最新：返回当前版本，不提供下载地址", async () => {
    const fetchImpl = fetchReturning(META)
    await expect(checkUserscriptUpdate(baseInput("0.3.2", fetchImpl))).resolves.toEqual({
      kind: "latest",
      version: "0.3.2",
    })
    expect(fetchImpl).toHaveBeenCalledWith(
      expect.stringContaining("jufe-algo-sync.meta.js?t=1234567890"),
      expect.objectContaining({ cache: "no-store" }),
    )
  })

  it("有更新：返回最新版本与下载地址", async () => {
    const fetchImpl = fetchReturning(META.replace("0.3.2", "0.3.3"))
    await expect(checkUserscriptUpdate(baseInput("0.3.2", fetchImpl))).resolves.toEqual({
      kind: "available",
      version: "0.3.3",
      downloadUrl: "https://example.test/userscript/jufe-algo-sync.user.js",
    })
  })

  it("失败：HTTP 非 2xx 或 meta 无版本都抛错", async () => {
    await expect(
      checkUserscriptUpdate(baseInput("0.3.2", fetchReturning("", 500))),
    ).rejects.toThrow()
    await expect(
      checkUserscriptUpdate(baseInput("0.3.2", fetchReturning("no version"))),
    ).rejects.toThrow()
  })
})
