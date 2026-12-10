import { expect, test, type Locator, type Page } from "@playwright/test"
import {
  VISUAL_ROUTES,
  VISUAL_THEMES,
  openVisualRoute,
  type VisualRoute,
  type VisualTheme,
} from "./mocks"

/**
 * W6-02/W6-03 + B4：三主题 × 1440/390 的溢出回归与布局关键区截图。
 *
 * 两类用例：
 * 1) 31 条路由 × 3 主题：只跑行为断言（页面级横向滚动、宽内容容器越界、pageerror、5xx），
 *    不再做全页截图比对（全页基线锁像素，与「只锁行为」冲突）。
 * 2) 3 个布局关键区（外壳侧栏 / 首页四卡 / 排行表格卡）× 3 主题 × 2 视口：
 *    对区元素做 toHaveScreenshot，共 18 张基线；区落在 / 与 /rank 两条稳定路由。
 *
 * 基线口径：基线缺失即失败（updateSnapshots: none）。基线只在 CI 的
 * update-visual-baselines.yml 生成，由人看差异图后提交（worknotes 06 §8）；
 * 本地一律 `--ignore-snapshots`，永不在 Windows 产 -win32.png。
 */
const THEMES: VisualTheme[] = [...VISUAL_THEMES]

/**
 * 宽内容容器：表格 / 热力图等必须在卡内滚动，不能把页面撑宽。
 * 这里用语义容器（AppTable 的 role=region、布局关键区与图表 testid）替代原来的 .card class 选择器。
 */
const OVERFLOW_TARGETS = [
  '[role="region"][aria-label="数据表格，可横向滚动"]',
  '[data-testid="layout-card"]',
  '[data-testid="home-cards"]',
  '[data-testid="stats-heatmap"]',
].join(", ")

/** 布局关键区：区 × 3 主题 × 2 视口 = 18 张基线，落在 / 与 /rank 两条稳定路由。 */
interface LayoutRegion {
  name: string
  routeName: string
  locator: (page: Page) => Locator
}

const LAYOUT_REGIONS: LayoutRegion[] = [
  {
    name: "layout-shell-sidebar",
    routeName: "home",
    locator: (page) => page.getByTestId("app-sidebar"),
  },
  {
    name: "layout-home-cards",
    routeName: "home",
    locator: (page) => page.getByTestId("home-cards"),
  },
  {
    name: "layout-rank-table",
    routeName: "rank",
    locator: (page) => page.getByTestId("layout-card"),
  },
]

const routeOf = (name: string): VisualRoute => {
  const found = VISUAL_ROUTES.find((route) => route.name === name)
  if (!found) throw new Error("视觉路由清单缺少 " + name)
  return found
}

for (const route of VISUAL_ROUTES) {
  for (const theme of THEMES) {
    test(route.name + " · " + theme + " · 溢出与异常断言", async ({ page }, testInfo) => {
      // 未捕获异常说明 fixture 形状或页面渲染有问题：不能只靠截图掩盖。
      const pageErrors: string[] = []
      page.on("pageerror", (error) => pageErrors.push(error.message))

      const serverErrors: string[] = []
      page.on("response", (response) => {
        if (!response.url().includes("/api/")) return
        if (response.status() < 500) return
        serverErrors.push(response.status() + " " + response.url())
      })

      await openVisualRoute(page, route, theme)

      // --- 1) 页面级横向溢出（W6-03 的硬断言） ---
      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        bodyScrollWidth: document.body.scrollWidth,
        innerWidth: window.innerWidth,
      }))
      const label = route.name + " / " + theme + " / " + testInfo.project.name
      expect(
        metrics.scrollWidth,
        label +
          "：页面出现横向滚动（scrollWidth=" +
          metrics.scrollWidth +
          " > innerWidth=" +
          metrics.innerWidth +
          "）",
      ).toBeLessThanOrEqual(metrics.innerWidth + 1)
      expect(
        metrics.bodyScrollWidth,
        label + "：body 出现横向滚动（bodyScrollWidth=" + metrics.bodyScrollWidth + "）",
      ).toBeLessThanOrEqual(metrics.innerWidth + 1)

      // --- 2) 宽内容容器不越出视口（超宽内容只能在容器内滚动） ---
      const overflowing = await page.evaluate((selector) => {
        return Array.from(document.querySelectorAll(selector))
          .map((element) => {
            const rect = element.getBoundingClientRect()
            return {
              testId: element.getAttribute("data-testid") ?? "",
              role: element.getAttribute("role") ?? "",
              left: Math.round(rect.left),
              right: Math.round(rect.right),
              width: Math.round(rect.width),
            }
          })
          .filter(
            (rect) => rect.width > 0 && (rect.right > window.innerWidth + 1 || rect.left < -1),
          )
      }, OVERFLOW_TARGETS)
      expect(
        overflowing,
        label +
          "：以下宽内容容器越出视口（应改为容器内滚动或长文本省略）：" +
          JSON.stringify(overflowing),
      ).toEqual([])

      expect(pageErrors, label + "：页面出现未捕获异常：" + pageErrors.join(" | ")).toEqual([])
      expect(serverErrors, label + "：出现 5xx 响应：" + serverErrors.join(" | ")).toEqual([])
    })
  }
}

for (const theme of THEMES) {
  for (const region of LAYOUT_REGIONS) {
    test(region.name + " · " + theme + " · 区截图", async ({ page }, testInfo) => {
      await openVisualRoute(page, routeOf(region.routeName), theme)
      // 手机档侧栏是抽屉（默认 translateX(-100%)）：先点汉堡展开，截「抽屉打开」这个布局态。
      if (region.name === "layout-shell-sidebar" && testInfo.project.name === "mobile") {
        await page.getByTestId("sidebar-hamburger").click()
        await expect(page.getByTestId("sidebar-scrim")).toBeVisible()
      }
      const target = region.locator(page)
      await expect(target).toBeVisible()
      await expect(target).toHaveScreenshot(region.name + "-" + theme + ".png", {
        animations: "disabled",
        caret: "hide",
      })
    })
  }
}
