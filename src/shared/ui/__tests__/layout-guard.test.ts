import { readdirSync, readFileSync } from "node:fs"
import { join, relative } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * 布局门禁：禁止用 100vw 撑满视口。
 *
 * 100vw 包含滚动条宽度，页面有滚动条时会比可视区宽，直接制造页面级横向滚动。
 * 固定定位的遮罩用 inset: 0，普通元素用 100%。
 */
const SRC = join(process.cwd(), "src")

function vueFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === "__tests__") continue
      vueFiles(full, acc)
    } else if (entry.name.endsWith(".vue")) {
      acc.push(full)
    }
  }
  return acc
}

describe("布局门禁：100vw", () => {
  it("组件样式里不出现 width: 100vw", () => {
    const files = vueFiles(SRC)
    expect(files.length).toBeGreaterThan(50)
    const offenders: string[] = []
    for (const file of files) {
      const text = readFileSync(file, "utf8")
      text.split(/\r?\n/).forEach((line, index) => {
        if (/^\s*(min-)?width:\s*100vw\b/.test(line)) {
          offenders.push(relative(SRC, file) + ":" + (index + 1) + " " + line.trim())
        }
      })
    }
    expect(offenders).toEqual([])
  })
})
