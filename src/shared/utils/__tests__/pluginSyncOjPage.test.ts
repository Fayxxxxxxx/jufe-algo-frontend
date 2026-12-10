/**
 * 洛谷 / QOJ 页面解析与 OJ 数据源单测（W3d-07 mock 版本的同一套解析器）。
 */
import { describe, expect, it, vi } from "vitest"
import {
  OjPageError,
  buildOjRecordUrl,
  createOjPageSource,
  discoverOjAccount,
  parseLuoguCurrentUid,
  parseLuoguRecordPage,
  parseQojCurrentUsername,
  parseQojRecordPage,
  qojTimeToIso,
  readLuoguUidCookie,
} from "../../../../packages/userscript/src/ojpages"

const UID = "123456"

const luoguRow = (id: number, status: number, uid = UID) => ({
  id,
  submitTime: 1765000000 + id,
  status,
  language: 34,
  problem: { pid: "P" + id, title: "Problem " + id },
  user: { uid: Number(uid) },
})

const luoguHtml = (rows: unknown[], perPage: number, count: number, uid = UID) => {
  const context = {
    currentUser: { uid: Number(uid) },
    currentData: { records: { result: rows, perPage, count } },
  }
  return (
    '<script>window._feInjection = JSON.parse(decodeURIComponent("' +
    encodeURIComponent(JSON.stringify(context)) +
    '"));</script>'
  )
}

const qojRow = (id: number, verdict: string, time: string, username = "alice") =>
  "<tr>" +
  '<td><a href="/submission/' +
  id +
  '">#' +
  id +
  "</a></td>" +
  '<td><a href="/problem/' +
  (600 + id) +
  '">Problem ' +
  (600 + id) +
  "</a></td>" +
  '<td><a href="/user/profile/' +
  username +
  '">' +
  username +
  "</a></td>" +
  "<td>" +
  verdict +
  "</td>" +
  "<td>100</td>" +
  "<td>256 MB</td>" +
  "<td>C++17</td>" +
  "<td>&nbsp;</td>" +
  "<td>" +
  time +
  "</td>" +
  "</tr>"

const qojHtml = (rows: string[], hasNext: boolean, username = "alice") =>
  '<div><a href="/user/profile/' +
  username +
  '">' +
  username +
  '</a> <a href="/logout">Logout</a></div>' +
  "<table><tbody>" +
  rows.join("") +
  "</tbody></table>" +
  (hasNext ? '<a href="/submissions?page=2&amp;submitter=' + username + '">Next</a>' : "")

describe("ojpages：洛谷解析", () => {
  it("解析当前 UID 与记录页（判题映射 / hasNext / remoteCount）", () => {
    const html = luoguHtml([luoguRow(1, 12), luoguRow(2, 6), luoguRow(3, 5)], 3, 5)
    expect(parseLuoguCurrentUid(html)).toBe(UID)
    const page = parseLuoguRecordPage(html, { expectedUid: UID, page: 1 })
    expect(page.remoteCount).toBe(5)
    expect(page.hasNext).toBe(true)
    expect(page.records.map((record) => record.verdict)).toEqual([
      "AC",
      "WRONG_ANSWER",
      "TIME_LIMIT_EXCEEDED",
    ])
    expect(page.records[0]).toMatchObject({
      external_submit_id: "1",
      problem_key: "P1",
      problem_name: "Problem 1",
      language: "C++",
    })
    expect(page.records[0].submitted_at).toBe(new Date((1765000000 + 1) * 1000).toISOString())
  })

  it("最后一页 hasNext=false；别人的提交页直接拒绝（不写数据）", () => {
    const last = parseLuoguRecordPage(luoguHtml([luoguRow(4, 12), luoguRow(5, 12)], 3, 5), {
      expectedUid: UID,
      page: 2,
    })
    expect(last.hasNext).toBe(false)

    let error: unknown
    try {
      parseLuoguRecordPage(luoguHtml([luoguRow(9, 12, "999")], 3, 1), {
        expectedUid: UID,
        page: 1,
      })
    } catch (value) {
      error = value
    }
    expect(error).toBeInstanceOf(OjPageError)
    expect((error as OjPageError).code).toBe("ACCOUNT_MISMATCH")
  })

  it("未登录 / 结构变化给出明确错误（不猜 HTML）", () => {
    expect(() => parseLuoguCurrentUid("<title>登录 - 洛谷</title>")).toThrow(OjPageError)
    expect(() => parseLuoguCurrentUid("<html>no context</html>")).toThrow(OjPageError)
  })

  it("Cookie 兜底：_uid 必须是正整数，缺失/非法返回 undefined", () => {
    expect(readLuoguUidCookie("a=1; _uid=123456; b=2")).toBe(UID)
    expect(readLuoguUidCookie("_uid=0")).toBeUndefined()
    expect(readLuoguUidCookie("_uid=abc")).toBeUndefined()
    expect(readLuoguUidCookie("foo=bar")).toBeUndefined()
  })

  it("记录页返回 needLogin / UserUnloginException 时抛 LOGIN_REQUIRED（不当布局变化）", () => {
    const contexts = [
      { data: { needLogin: 1 } },
      { data: { error: { errorType: "LuoguWeb\\Spilopelia\\Exception\\UserUnloginException" } } },
    ]
    for (const context of contexts) {
      const html =
        '<script>window._feInjection = JSON.parse(decodeURIComponent("' +
        encodeURIComponent(JSON.stringify(context)) +
        '"));</script>'
      let error: unknown
      try {
        parseLuoguRecordPage(html, { expectedUid: UID, page: 1 })
      } catch (value) {
        error = value
      }
      expect((error as OjPageError).code).toBe("LOGIN_REQUIRED")
    }
  })
})

describe("ojpages：QOJ 解析", () => {
  it("解析用户名、判题文本、时间（UTC+8）与 hasNext", () => {
    const html = qojHtml(
      [
        qojRow(5000, "Accepted", "2026-12-08 23:00:00"),
        qojRow(5001, "Wrong Answer", "2026-12-08 23:01:00"),
      ],
      true,
    )
    expect(parseQojCurrentUsername(html)).toBe("alice")
    const page = parseQojRecordPage(html, { expectedUsername: "alice", page: 1 })
    expect(page.hasNext).toBe(true)
    expect(page.records[0].verdict).toBe("AC")
    expect(page.records[0].problem_key).toBe("5600")
    expect(page.records[1].verdict).toBe("WRONG_ANSWER")
    expect(page.records[0].submitted_at).toBe("2026-12-08T15:00:00.000Z")
    expect(qojTimeToIso("not-a-time")).toBeUndefined()
  })

  it("人机验证 / 账号不一致 / 未登录都停下", () => {
    expect(() => parseQojCurrentUsername("Just a moment...")).toThrow(OjPageError)
    expect(() =>
      parseQojRecordPage("Just a moment...", { expectedUsername: "alice", page: 1 }),
    ).toThrow(OjPageError)
    expect(() =>
      parseQojRecordPage(
        qojHtml([qojRow(1, "Accepted", "2026-12-08 23:00:00", "bob")], false, "bob"),
        { expectedUsername: "alice", page: 1 },
      ),
    ).toThrow(OjPageError)
    expect(() => parseQojCurrentUsername("<html>nothing</html>")).toThrow(OjPageError)
  })
})

describe("ojpages：数据源与 URL 安全", () => {
  it("remoteCount 走完所有页并缓存，fetchPage 不再重复请求", async () => {
    const fetcher = vi.fn(async (url: string) => {
      const parsed = new URL(url)
      const page = Number(parsed.searchParams.get("page") ?? "1")
      const rows =
        page === 1
          ? [luoguRow(1, 12), luoguRow(2, 6), luoguRow(3, 12)]
          : [luoguRow(4, 12), luoguRow(5, 12)]
      return {
        url,
        status: 200,
        text: luoguHtml(rows, 3, 5),
      }
    })
    const source = createOjPageSource({
      platform: "LUOGU",
      account: UID,
      origin: "https://www.luogu.com.cn",
      fetchPage: fetcher,
      perPage: 3,
    })
    await expect(source.remoteCount()).resolves.toBe(5)
    expect(fetcher).toHaveBeenCalledTimes(2)
    const pageOne = await source.fetchPage(1)
    expect(pageOne.records).toHaveLength(3)
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it("只允许白名单 origin；未知站点 URL 直接拒绝", () => {
    expect(buildOjRecordUrl("LUOGU", "https://www.luogu.com.cn", UID, 1)).toBe(
      "https://www.luogu.com.cn/record/list?user=123456&page=1",
    )
    expect(buildOjRecordUrl("QOJ", "https://qoj.ac", "alice", 2)).toBe(
      "https://qoj.ac/submissions?page=2&submitter=alice",
    )
    expect(() => buildOjRecordUrl("QOJ", "https://evil.example", "alice", 1)).toThrow(OjPageError)
  })

  it("discoverOjAccount：QOJ 从页面头部取当前用户名", async () => {
    const fetcher = async (url: string) => ({
      url,
      status: 200,
      text: qojHtml([qojRow(1, "Accepted", "2026-12-08 23:00:00")], false),
    })
    await expect(
      discoverOjAccount({ platform: "QOJ", origin: "https://qoj.ac", fetchPage: fetcher }),
    ).resolves.toBe("alice")
  })

  it("discoverOjAccount：洛谷优先用当前页 HTML / _uid Cookie，不 fetch 首页", async () => {
    const fetcher = vi.fn(async (url: string) => ({ url, status: 200, text: "" }))
    await expect(
      discoverOjAccount({
        platform: "LUOGU",
        origin: "https://www.luogu.com.cn",
        fetchPage: fetcher,
        currentPageHtml: luoguHtml([], 20, 0),
      }),
    ).resolves.toBe(UID)
    expect(fetcher).not.toHaveBeenCalled()

    await expect(
      discoverOjAccount({
        platform: "LUOGU",
        origin: "https://www.luogu.com.cn",
        fetchPage: fetcher,
        currentPageHtml: "<html>no context</html>",
        cookie: "_uid=" + UID,
      }),
    ).resolves.toBe(UID)
    expect(fetcher).not.toHaveBeenCalled()
  })

  it("discoverOjAccount：当前页与 Cookie 都没有时才 fetch 首页兜底", async () => {
    const fetcher = vi.fn(async (url: string) => ({
      url,
      status: 200,
      text: luoguHtml([], 20, 0),
    }))
    await expect(
      discoverOjAccount({
        platform: "LUOGU",
        origin: "https://www.luogu.com.cn",
        fetchPage: fetcher,
      }),
    ).resolves.toBe(UID)
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(fetcher).toHaveBeenCalledWith("https://www.luogu.com.cn/")
  })
})
