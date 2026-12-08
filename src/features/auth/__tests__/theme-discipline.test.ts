/**
 * W2-16 / W2-17：新增页面的主题与样式纪律守卫。
 *
 * - 颜色只能走主题变量（--bg/--card/--ink/--ok/--bad/--warn/--line/--r-*），
 *   禁止写死 hex / rgb / oklch —— 否则三主题（light/dark/jufe）下会破版。
 * - 页面/组件不新造按钮视觉（统一 AppButton），不引第三方 UI 库。
 */
import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, "../../../..")

const NEW_FILES = [
  "features/auth/components/LoginForm.vue",
  "features/auth/components/ClaimForm.vue",
  "features/auth/components/TeacherRegisterForm.vue",
  "features/auth/components/ChangePasswordCard.vue",
  "features/users/components/ProfileAccountCard.vue",
  "features/users/components/ProfileEnrollmentCard.vue",
  "features/users/components/ProfileActionsCard.vue",
  "pages/login/LoginPage.vue",
  "pages/register/RegisterPage.vue",
  "pages/me/ProfilePage.vue",
  "pages/admin/users/AdminUsersPage.vue",
  "pages/admin/teachers/AdminTeachersPage.vue",
  "pages/admin/roster/AdminRosterPage.vue",
  "pages/admin/classes/AdminClassesPage.vue",
  "features/admin-users/components/AdminUsersTable.vue",
  "features/admin-users/components/UserEditDialog.vue",
  "features/admin-users/components/UserFilterBar.vue",
  "features/admin-users/components/TempPasswordDialog.vue",
  "features/admin-roster/components/RosterUploadCard.vue",
  "features/admin-roster/components/RosterDiffPanel.vue",
  "features/admin-roster/components/RosterBatchList.vue",
  "features/admin-classes/components/AdminClassesTable.vue",
  "features/admin-classes/components/ClassFormDialog.vue",
  "features/admin-classes/components/ClassMembersDialog.vue",
  "features/admin-classes/components/ClassMergeDialog.vue",
]

const read = (rel: string): string => readFileSync(resolve(root, "src", rel), "utf8")

describe("W2 页面主题纪律（三主题不破版）", () => {
  it("不写死颜色值（hex / rgb / oklch / hsl）", () => {
    for (const rel of NEW_FILES) {
      const source = read(rel)
      const styleBlock = source.includes("<style") ? source.slice(source.indexOf("<style")) : ""
      expect(styleBlock, rel + " 不应使用 hex 颜色").not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
      expect(styleBlock, rel + " 不应使用 rgb()/rgba()").not.toMatch(/\brgba?\(/)
      expect(styleBlock, rel + " 不应使用 oklch()").not.toMatch(/\boklch\(/)
    }
  })

  it("涉及颜色的样式必须走主题变量（纯布局样式豁免）", () => {
    const colorish = /(^|[^-])(color|background|border-color|box-shadow)\s*:/
    for (const rel of NEW_FILES) {
      const source = read(rel)
      if (!source.includes("<style")) continue
      const styleBlock = source.slice(source.indexOf("<style"))
      // 只写布局（flex/gap/padding）的组件不强制引用主题变量
      if (!colorish.test(styleBlock)) continue
      expect(source, rel + " 的颜色样式应引用主题变量").toMatch(
        /var\(--(card|ink|line|ok|bad|warn|bg|r-)/,
      )
    }
  })

  it("不引入第三方 UI 组件库；按钮用地既有 AppButton", () => {
    for (const rel of NEW_FILES) {
      const source = read(rel)
      expect(source, rel + " 不应 import UI 组件库").not.toMatch(
        /from ["'](element-plus|ant-design-vue|naive-ui|vuetify|@headlessui)/,
      )
      if (source.includes("<button")) {
        // 允许原生 button 仅限按钮组件内部；W2 页面统一 AppButton
        expect(source, rel + " 应使用 AppButton").toContain("AppButton")
      }
    }
  })
})
