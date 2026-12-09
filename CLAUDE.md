# CLAUDE.md

这个仓库给 AI 看的完整说明都在 [AGENTS.md](./AGENTS.md)，**一切以那边为准**。这里只留 5 句最关键的提醒，免得两份文档写重了对不上：

- 动代码前先读 [AGENTS.md](./AGENTS.md)，重点看「数据层 / 路由权限 / UI 硬规则」和「协作红线」。
- 页面不直接发请求、不 import 生成类型；请求统一走 `features/<domain>/api.ts` → `@/shared/api/client`。
- 视觉以 [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)（v11 基线）为准；按钮用 `src/shared/ui/AppButton.vue`，颜色只走主题变量。
- 能不能合并看 GitHub 上 `Frontend CI` 有没有全绿（lint / format / test / build / gen:api diff），别凭本地感觉判断。
- 当前是 greenfield 重构线（`refactor/greenfield`）；`main` 是旧 v1 冻结线，负责人批准前不要往 `main` 提 PR。
