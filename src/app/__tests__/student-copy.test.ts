/**
 * 学生页文案门禁：实现说明不得再长回学生页面。
 *
 * 扫描范围（只扫学生能看到的字，不扫可执行代码）：
 * - src/pages 下所有 .vue 的 <template> 段：去掉 HTML 注释、{{ 插值 }} 与
 *   class / style / data-* / :bind / @event / v-* 表达式后，剩下的元素文本与
 *   title / aria-label / placeholder 等静态属性都算页面文案；
 * - src/app/router/index.ts 的字符串字面量：meta.title 会进页头与面包屑，同样不许带实现说明；
 *   用 TypeScript AST 取字面量，注释和标识符不会被误判。
 *
 * 命中即失败，报 文件:行号 + 命中词 + 原行。
 * 白名单按「文件 + 精确行文本 + 词」登记，只用于存量且本次不清理的文案：
 * 行文本一改就必须重新判断；存量清理后条目会因「未命中」报错，提醒删除，避免白名单长期漂移。
 */
import { readdirSync, readFileSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import ts from "typescript"
import { describe, expect, it } from "vitest"

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, "../../..")
const pagesRoot = resolve(repoRoot, "src/pages")
const routerFile = resolve(repoRoot, "src/app/router/index.ts")

interface Ban {
  word: string
  pattern: RegExp
}

/** 禁用词：页面文案里出现即说明学生在读实现细节。 */
const BANNED: Ban[] = [
  { word: "OJD", pattern: /(?<![A-Za-z_-])OJD(?![A-Za-z_-])/i },
  { word: "OJI", pattern: /(?<![A-Za-z_-])OJI(?![A-Za-z_-])/i },
  { word: "游标", pattern: /游标/ },
  { word: "二次口径", pattern: /二次口径/ },
  { word: "异步投递队列", pattern: /异步投递队列/ },
  { word: "协议版本", pattern: /协议版本/ },
  { word: "幂等", pattern: /幂等/ },
  { word: "PKCE", pattern: /(?<![A-Za-z_-])PKCE(?![A-Za-z_-])/i },
  { word: "claim code", pattern: /(?<![A-Za-z])claim\s+code(?![A-Za-z])/i },
  { word: "GM 存储", pattern: /GM\s+存储/i },
  { word: "X-CSRF-Token", pattern: /X-CSRF-Token/i },
  { word: "/api/", pattern: /\/api\//i },
]

/** 数字码只认独立出现：2026-12-10、1.409、426px、4096 都不算。 */
const NUMERIC_BAN = /(?<![\w.-])(?:409|422|426|429)(?![\w.-])/g

interface Hit {
  file: string
  line: number
  text: string
  word: string
}

/** 白名单条目：按「文件 + 精确行文本 + 词」登记，只登记确实必须保留的文案。 */
interface AllowEntry {
  file: string
  lineText: string
  words: string[]
  reason: string
}

/** 当前为空：存量实现说明已清理完。新增条目必须写明为什么学生需要看到它。 */
const ALLOWLIST: AllowEntry[] = []

const toPosix = (path: string): string => relative(repoRoot, path).split("\\").join("/")

const blankKeepingNewlines = (text: string): string => text.replace(/[^\n]/g, " ")

/** 找 SFC 顶层 <template> 块（按嵌套深度配对），块外全部抹成空白，保持行号不变。 */
const maskNonTemplate = (source: string): string => {
  let depth = 0
  let start = -1
  let end = -1
  for (const tag of source.matchAll(/<\/?template\b[^>]*>/gi)) {
    if (tag[0].startsWith("</")) {
      depth -= 1
      if (depth === 0) {
        end = (tag.index ?? 0) + tag[0].length
        break
      }
    } else {
      if (depth === 0) start = tag.index ?? -1
      depth += 1
    }
  }
  if (start < 0 || end < 0) return blankKeepingNewlines(source)
  return (
    blankKeepingNewlines(source.slice(0, start)) +
    source.slice(start, end) +
    blankKeepingNewlines(source.slice(end))
  )
}

const NOISE_ATTRIBUTE =
  /(\s)(?:class|style|data-[\w-]+|:[\w.-]+|@[\w.:-]+|v-[\w.:-]+|#[\w.-]+)=("[^"]*"|'[^']*')/g

/** 页面文案 = 模板去掉注释、插值、绑定表达式与非文案属性后的剩余文本。 */
const visibleTemplateText = (source: string): string =>
  maskNonTemplate(source)
    .replace(/<!--[\s\S]*?-->/g, blankKeepingNewlines)
    .replace(/\{\{[\s\S]*?\}\}/g, blankKeepingNewlines)
    .replace(NOISE_ATTRIBUTE, (match) => blankKeepingNewlines(match))

const listVueFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return listVueFiles(path)
    return entry.name.endsWith(".vue") ? [path] : []
  })

/** 命中判定看遮蔽后的模板；报告与白名单用原文件行，便于人读。 */
const scanText = (file: string, text: string, originalLines: string[]): Hit[] => {
  const hits: Hit[] = []
  text.split("\n").forEach((line, index) => {
    const snippet = (originalLines[index] ?? line).trim()
    if (snippet === "") return
    for (const code of line.match(NUMERIC_BAN) ?? []) {
      hits.push({ file, line: index + 1, text: snippet, word: code })
    }
    for (const ban of BANNED) {
      if (ban.pattern.test(line)) {
        hits.push({ file, line: index + 1, text: snippet, word: ban.word })
      }
    }
  })
  return hits
}

const scanPages = (): Hit[] =>
  listVueFiles(pagesRoot)
    .sort()
    .flatMap((path) => {
      const source = readFileSync(path, "utf8")
      return scanText(toPosix(path), visibleTemplateText(source), source.split("\n"))
    })

const scanRouterStrings = (): { hits: Hit[]; literalCount: number } => {
  const source = readFileSync(routerFile, "utf8")
  const sourceLines = source.split("\n")
  const sourceFile = ts.createSourceFile(routerFile, source, ts.ScriptTarget.Latest, true)
  const file = toPosix(routerFile)
  const hits: Hit[] = []
  let literalCount = 0
  const visit = (node: ts.Node): void => {
    if (ts.isStringLiteralLike(node)) {
      literalCount += 1
      const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile))
      const snippet = (sourceLines[line] ?? "").trim()
      for (const code of node.text.match(NUMERIC_BAN) ?? []) {
        hits.push({ file, line: line + 1, text: snippet, word: code })
      }
      for (const ban of BANNED) {
        if (ban.pattern.test(node.text)) {
          hits.push({ file, line: line + 1, text: snippet, word: ban.word })
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
  return { hits, literalCount }
}

interface CheckResult {
  violations: Hit[]
  stale: AllowEntry[]
}

const check = (hits: Hit[]): CheckResult => {
  const used = new Set<AllowEntry>()
  const violations = hits.filter((hit) => {
    const entry = ALLOWLIST.find(
      (item) =>
        item.file === hit.file && item.lineText === hit.text && item.words.includes(hit.word),
    )
    if (!entry) return true
    used.add(entry)
    return false
  })
  return { violations, stale: ALLOWLIST.filter((entry) => !used.has(entry)) }
}

const formatResult = ({ violations, stale }: CheckResult): string => {
  if (violations.length === 0 && stale.length === 0) return ""
  const lines: string[] = []
  if (violations.length > 0) {
    lines.push("学生页出现实现说明禁用词（学生不需要知道实现方式）：")
    for (const hit of violations) {
      lines.push(`  ${hit.file}:${hit.line}  [${hit.word}]  ${hit.text}`)
    }
    lines.push("修复：改成学生能看懂的文案；确有必要保留，才登记 ALLOWLIST 并写清理由。")
  }
  if (stale.length > 0) {
    if (lines.length > 0) lines.push("")
    lines.push("白名单条目未命中（对应文案已改或已清）：请删除这些条目，避免门禁被长期放宽。")
    for (const entry of stale) {
      lines.push(`  ${entry.file}  [${entry.words.join(", ")}]  ${entry.reason}`)
    }
  }
  return lines.join("\n")
}

describe("学生页文案门禁（实现说明不得回流）", () => {
  it("扫描范围有效：页面模板非空，路由字面量可提取", () => {
    const files = listVueFiles(pagesRoot)
    expect(files.length).toBeGreaterThan(0)
    for (const path of files) {
      expect(
        visibleTemplateText(readFileSync(path, "utf8")).trim().length,
        toPosix(path),
      ).toBeGreaterThan(0)
    }
    expect(scanRouterStrings().literalCount).toBeGreaterThan(50)
  })

  it("页面模板与路由文案不含实现说明禁用词", () => {
    const hits = [...scanPages(), ...scanRouterStrings().hits]
    expect(formatResult(check(hits))).toBe("")
  })
})
