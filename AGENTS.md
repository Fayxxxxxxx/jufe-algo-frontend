# JUFE Algo Frontend — 开发者与 AI 必读

> **这是前端仓对 AI 和协作者的唯一权威说明。** 改代码前先读完；其他文档各司其职，别在别处重复抄一份导致内容漂移。
>
> **状态（2026-12-09）**：greenfield 全量重构**已完成**（预发布，尚未上生产）。页面 / 路由 / 守卫 / feature / 权限的**目标口径**见后端仓 `docs/架构重构/附录/J-前端信息架构清单.md`；**路由以 [`src/app/router/index.ts`](./src/app/router/index.ts) 为准**，两者冲突时按 router 的实际行为开发，并回写 J。
>
> 旧 v1 的 `views/`、`stores/`、`utils/api.ts`、`utils/http.ts`、旧 `/dashboard/*` 后台描述**已删除 / 作废**；不要从旧分支、旧文档或 `legacy-before-greenfield` tag 抄写法。

---

## 一、项目一句话与技术栈

JUFE Algo（枫零社算法训练数据平台）的 Vue 3 前端：展示 6 个 OJ 的刷题统计 / 热力图 / 排行榜 / 班级与团队 / 任务 / 比赛 / 文化 / 公告与后台管理，并负责洛谷 / QOJ 插件授权页；**前端不直接抓任何 OJ**。

| 层          | 选型                                                                                                                                      |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 框架        | Vue 3（`<script setup lang="ts">`）+ TypeScript 5.9                                                                                       |
| 构建        | Vite 8（rolldown）+ `vue-tsc`；Node **22.12+**（`engines >=22.12 <23`，`.nvmrc` = 22.23.5，npm 10.9.9）                                   |
| 状态 / 路由 | Pinia + `vue-router`（history）                                                                                                           |
| 服务端状态  | **feature composable（`use<X>.ts`）+ `ref`/`computed` + 显式轮询**（`setTimeout` 递归）；**当前没有 vue-query**（见下方口径声明与 §三.4） |
| HTTP        | `openapi-fetch` + **生成类型**（`src/api/gen/types.ts`）                                                                                  |
| 图表 / 内容 | ECharts + vue-echarts；Markdown 用 `marked` + `DOMPurify`                                                                                 |
| 样式        | **纯 CSS 变量**（无 Tailwind、无预处理器、无第三方 UI 组件库）；三主题（白天 / 夜间 / 酱菜红）                                            |
| 脚本        | `packages/userscript/` 独立 package，esbuild 出单文件 IIFE                                                                                |
| 明确没有    | Axios / crypto-js（已从依赖移除）；UI 组件库；前端成就阈值 / 团队规则计算                                                                 |

> 接口契约以后端仓 OpenAPI 为准；前端只消费生成类型，不手写接口 DTO。
>
> **口径声明（2026-12-09，按代码事实）**：`@tanstack/vue-query` 曾写在设计口径里，但代码从未用过 —— 全站服务端状态都是 feature composable + `ref`/`computed` + 手写游标与轮询。该依赖与 `src/main.ts` 的 `VueQueryPlugin` 注册已移除（`git grep` 0 引用）。**读代码按事实读，不要假设存在 query key / `useInfiniteQuery` / `refetchInterval`。**

---

## 二、目录

```text
src/
├── app/                 # 入口与壳：router/index.ts（路由 + 守卫）、nav.ts、layout/、ErrorBoundary.vue
├── pages/               # 路由级页面（按目录懒加载；53 条路由记录 / 附录 J 43 页，以 router 为准）
├── features/            # 目标 13 个域（附录 J）：auth users org team oj stats rank contest task culture content exports admin
│   └── <domain>/        # api.ts（传输转换）/ use<X>.ts（composable：ref/computed + 轮询）/ components/ / index.ts
├── shared/
│   ├── api/             # client.ts（openapi-fetch 唯一实现）；problem / CSRF / 401 拦截都在这里
│   ├── stores/          # auth（用户 / 角色 / 登录态）
│   ├── ui/              # AppButton、AppModal、AppPagination、Toast、Markdown、五态 states/
│   └── utils/           # date / verdict / platform / role / pagination / theme / toast / markdown ...
├── api/
│   ├── gen/types.ts     # openapi-typescript 生成物（禁止手改；只允许 feature api 层 import）
│   └── client.ts        # 兼容再导出；新代码从 @/shared/api/client 引入
├── assets/css/          # theme.css（唯一调色板）、design-system.css、table.css、navagation.css、fontsize.css
└── test/                # Vitest setup + MSW handlers/server
packages/userscript/     # 洛谷 / QOJ 油猴脚本源码 + 构建 + 模拟
e2e/                     # Playwright：真栈链路 + visual/ 视觉与 a11y
deploy/                  # 前端部署脚本（Nginx 模板由后端仓统一渲染）
docs/screenshots/        # README 预览截图（不参与打包）
```

- **当前实现把 `admin` 拆成了 `features/admin-*`（admin-users / admin-roster / admin-classes / admin-ops），`org` 能力落在 `users` / `admin-classes`，导出目录名是 `exports`**；这是收口期的过渡，目标 13 域见附录 J，新增代码不要再扩大拆分。
- 页面目录名与 J 可能有细微差异（例如 `pages/me` 承载多个「我的」页面）；**以 router 为准**，不要为了对齐文档去改路由。

---

## 三、写代码必须遵守的硬规则

### 1. 数据层：页面不碰 HTTP

- 页面（`src/pages/**`）**只能 import feature 的 `index.ts`**，不直接 `fetch` / `axios` / `openapi-fetch`，也不直接 import `@/api/gen/types`。
- 所有请求集中在 `features/<domain>/api.ts`：用 `@/shared/api/client` 的 `client`，负责「生成类型 → 领域模型」的传输转换（RFC3339 → Date、problem、cursor）；feature 的 `use<X>.ts` composable 再用 `ref`/`computed` 持有状态并显式调用 api（游标分页、轮询都写在 composable 里，**没有 vue-query**）。
- **features 之间禁止横向 import**（ESLint 边界）；需要跨域组合时在 `pages/` 编排。
- **生成物禁改**：`src/api/gen/types.ts` 只能由 `npm run gen:api` 重生成；契约变了却忘记生成，CI 会红。
- 错误统一 problem+json：401 由 client 清 store 并跳 `/login?redirect=`；接口 403 由页面用 `NoPermission` / 错误态呈现（只有路由守卫不满足才跳 `/403`）；4xx/5xx 用页面错误态或 Toast，不要弹裸「操作失败」。
- 登录态是 HttpOnly Cookie（`jufe_sid`）；**不要把 token 持久化到浏览器存储**；写请求带 CSRF（由 client 从会话接口拿到的 token 注入）。

### 2. 路由与权限

- 路由全部懒加载：`() => import("@/pages/<x>/...vue")`；菜单与路由同源（`src/app/nav.ts`），不要在页面里写死导航。
- 公开页只有 `/login`、`/register`；其余先 `await auth.ensureInitialized()`，未登录 → `/login?redirect=<站内相对路径>`。
- 角色守卫用 `meta.requiresRole: "staff" | "admin"`：`staff` = 助教 / 管理员 / 教师，`admin` = 仅管理员；不满足 → **`/403`**（不静默回首页）。
- 后台路由已统一为 `/dashboard/*`（A01~A11 + 同步作业，见附录 J / `src/app/nav.ts`）；旧 `/admin/*` 只保留永久 redirect，**以 `src/app/router/index.ts` 为准**，不要按旧文档写死。
- **前端守卫只做显示 / 路由，不是权限依据**；数据权限以后端 403/404 为准（08 §0.1）。
- 角色判断用 `shared/utils/role.ts` 与 auth store 的能力字段，**禁止手写角色数字**。

### 3. UI / 视觉（v11 基线）

- **唯一视觉权威**：[DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)（v11 基线）。原 v11 评审 demo（`layout-v11.html`）已删除，token / 间距 / 断点全部收敛在本文件，不再引用外部原型。
- 按钮一律用 [`src/shared/ui/AppButton.vue`](./src/shared/ui/AppButton.vue)（`variant` = default / primary / danger / ghost；`size` = sm / md / lg / icon）；不要在页面里新造按钮视觉。
- **颜色只走 `theme.css` 的主题变量**（`--bg/--card/--ink/--accent/--primary/--ok/--bad/--warn/--oj-*`…）；禁止写死新色值；旧变量名（`--background-color-*`、`--neon-cyan` 等）只给未重画页面兜底，新代码禁用。
- 字体继承全局 `--font` / `--mono`；不要局部改成 Arial / 微软雅黑。
- 间距只用 4 / 8 / 12 / 16 / 20 / 24 / 32；断点只用 1200 / 1024 / 860 / 640 / 480；隐列用 `.hide-*`，不要自造断点。
- 卡片：14px 圆角 + 1px 边框 + 无重阴影；卡头 40px；不写死 `height`；宽表格 / 热力图必须在卡片内滚动。
- 五态统一：`EmptyState` / `LoadingState` / `ErrorState` / `NoPermission` / `LongText`（`src/shared/ui/states/`）；长文本单行省略 + `title`，数值列不省略。
- 平台中文名统一 `shared/utils/platform.ts`；OJ 色点用 `--oj-*`，不写死 hex。
- 改任何页面必须过 **3 套主题 × 1440×900 与 390 宽**，整页不能出现横向滚动条；公共类视觉不要在页面 `<style scoped>` 里重写（scoped 只写布局）。
- **不引入第三方 UI 组件库、Tailwind、CSS 预处理器**；新增运行时依赖需负责人批准。

### 4. 状态 / 交互

- **服务端状态（当前事实）**：放在 feature 的 `use<X>.ts` composable —— `ref` / `computed` 持有数据、加载态与错误态；`onMounted` 触发首次加载；keyset 游标分页手写（`nextCursorOf` + 「加载更多」追加）。
- **轮询（当前事实）**：`setTimeout` 递归自调度，按固定间隔（未读 60s）或响应头 `Retry-After` / 作业状态（导出 3s，超 2 分钟停止并提示）；`document.hidden` 时暂停、可见时立即刷新，`onBeforeUnmount` 清理定时器。
- **没有 vue-query**：不要按「设计口径」写 `useQuery` / `useInfiniteQuery` / `refetchInterval`；要加缓存层得先经负责人批准并重新引入依赖。
- 全局客户端状态（登录用户、主题）放 Pinia；不要用事件总线传业务数据。
- 主题切换逻辑在 `shared/utils/theme.ts`，落在 `<html data-theme="light|dark|jufe">`；不要在页面里改 `data-theme`。
- 删除 / 解散 / 归档等危险操作要二次确认（后端也会二次校验）。

---

## 四、常用命令

```bash
npm ci               # 严格按 package-lock 安装；不要随手 npm install 改依赖树
npm run dev          # 开发服务 http://127.0.0.1:3000；/api 原样代理到 127.0.0.1:8000（不改写路径）
npm run lint         # ESLint（含 features/pages 边界规则）
npm run type-check   # vue-tsc
npm run test         # Vitest（run 模式）
npm run build        # type-check + build-only（CI 用这个）
npm run build-only   # 只打包，不做类型检查
npm run format:check # Prettier 只检查（CI 必跑）
npm run gen:api      # 从后端契约重新生成 src/api/gen/types.ts
npm run e2e          # Playwright（需先起 e2e 栈并设置 E2E_BASE_URL / E2E_BACKEND_URL）
npm run e2e:stack -- up   # 起一次性 e2e 栈（migrate + seed + serve + vite dev；-- down 清理）
npx playwright test -c playwright.visual.config.ts --list  # 视觉/a11y 用例清单（无浏览器时用）
```

油猴脚本（独立 package，不参与根 `type-check`）：

```bash
node packages/userscript/build.mjs --check   # 构建 + 断言，不落盘
node packages/userscript/scripts/simulate.mjs           # 模拟全链路
node node_modules/typescript/bin/tsc -p packages/userscript/tsconfig.json
```

**CI 门禁**（`.github/workflows/ci.yml`）：gitleaks → `npm ci` → `npm audit --omit=dev --audit-level=high`（生产依赖 0 high / critical）→ `lint` → `format:check` → `test` → `build` → `gen:api` diff（`src/api/gen` 必须与后端契约一致）→ 上传 dist。PR 必须全绿。

**本机沙箱注意**：

- Vitest 默认可能用子进程 worker；受限环境被拦时用 `npm run test -- --pool=threads`（等价 `npx vitest run --pool=threads`）。
- `npm run build` 会并行跑 `type-check` + `build-only`；沙箱里子进程受限时，先 `npm run build-only` 验证打包，再单独 `npm run type-check`；**CI 仍以 `npm run build` 为准**。
- Node 必须是 22.x（`.nvmrc` = 22.23.5）；本机没有 Node 22 时用工作区 `.tmp/w0-smoke/node22`。
- 真栈 e2e / 视觉回归需要浏览器、后端和数据库；本机跑不了就以 CI nightly 为准，不要用 mock 冒充验收。

---

## 五、测试

- **组件 / 单元**：Vitest + happy-dom + @vue/test-utils；MSW mock 接口（`src/test/msw/`）。测试文件放页面/组件附近的 `__tests__`（后台页与跨页流程集中在 `src/pages/__tests__` / `src/pages/admin/__tests__`），命名 `*.test.ts`。
- **流程 / 回归**：关键页面五态、轮询、401/403、表单校验、权限隐藏、边界（features 横 import 必须被 ESLint 拦）。
- **Playwright**：
  - 真栈链路在 `e2e/`（先 `npm run e2e:stack -- up`，再按脚本提示带 `E2E_BASE_URL` / `E2E_BACKEND_URL` 跑 `npx playwright test`），依赖后端二进制 + PostgreSQL，归 CI nightly / 发布前；
  - 视觉回归 + a11y 在 `e2e/visual/`，配置 `playwright.visual.config.ts`，**只 mock 页面 API、不依赖后端**；截图基线入库后才有比对能力。
- 禁止用「只测纯函数返回值」冒充页面验收；页面验收看五态、三主题、两宽度和真实交互。
- 测试失败先修实现或测试，禁止 `skip` / 放宽断言 / 删除用例来让 CI 绿。

---

## 六、部署（前端视角）

- 前端 `dist/` 由后端发布脚本一起构建 / 发布；Nginx 站点与 `/api/` 反代模板在后端仓 `deploy/nginx/`，由脚本渲染，**不要上服务器手改 `/etc/nginx`**。
- 同源部署：浏览器只访问 `/api/*`，Nginx 原样转给 `127.0.0.1:8000`（**不做 `/api → /v1` 改写**）；SPA 用 `try_files ... /index.html`。
- 油猴脚本随前端版本构建，静态发布到 `/userscript/`；bump 版本要用 `--release` 并遵守版本闸门。
- 部署契约以后端仓 `docs/架构重构/00 §8` / `附录 H §9` 为准；[DEPLOYMENT.md](./DEPLOYMENT.md) 是 greenfield 前端部署速览（前端随后端发布脚本一起构建/发布）。
- `deploy/.env` 不在 git；不要 `rm -rf` 服务器目录。

---

## 七、协作红线

1. 走 PR：分支 → CI 全绿 → squash 合并 → 删远端分支；greenfield 基线是 `refactor/greenfield`，**负责人批准前不提 PR、不推 `main`**。
2. **CI 必须绿**；禁止 `|| true` / `continue-on-error` / 删检查项 / 放宽断言。
3. **提交信息按下方「提交信息规范」**；`git add` 用显式路径，不要 `git add -A`。
4. 不改生成物（`src/api/gen/types.ts`）；契约变更由后端先改 OpenAPI，前端再 `npm run gen:api`。
5. 不提交密钥 / Token / Cookie / 个人数据；gitleaks 会拦。
6. 视觉改动必须过三主题两宽度；不引入 UI 库或新依赖「顺手美化」。

### 提交信息规范

提交信息是写给后来的人看的记录。读者没有参与过任何决策，他手上只有 commit 和 diff。

格式：

```
type(scope): 一句话摘要

为什么改、边界在哪。有行为或契约变化时必写；纯机械改动可以只留标题。
```

- `type`：feat / fix / refactor / perf / docs / test / build / ci / chore
- `scope`：受影响的模块（web、api、oji、org、deploy…），不确定可省
- 摘要：中文，50 字以内，动词开头，不加句号，只回答「改了什么」
- 正文：回答「为什么」和「影响哪里」；一件事一行，3~5 行为宜——写不下说明该拆 PR
- 正文不复述 diff：标题加 diff 就能看懂的，不写

不要出现：

- 内部编号与阶段名（W1、M2、D21、R59 之类）——读者没参与过那些决策
- 讨论过程、需求转述、「按负责人要求」
- 「优化了体验」「提升健壮性」这类没有信息量的话
- AI 生成的痕迹与自我描述

好：

```
refactor(web): 去掉顶栏，标题下沉到内容区

顶栏标题与页面 h1 重复，副标题多在讲实现（OJD、游标、分页偏移）。
改为面包屑承载层级，页面头只留标题与右侧操作。
```

差：

```
refactor(web): W1-F04 按讨论结论删 subtitle（第 3 轮）
```

需要时再加页脚：`Refs: #123`、`BREAKING CHANGE: <影响与迁移方式>`。

### 文档只写现状

仓库里只保留描述**当前状态**的文档：架构、契约、规则、设计基线。
计划、进度、决策记录、踩坑过程不进仓库——过程材料放工作区 `worknotes/`（不在任何 git 仓内），
稳定结论回写到本文档或对应设计文档，**变更的理由写进 commit 正文**。

---

## 八、本仓库文档索引

| 文档                                              | 内容                                                            |
| ------------------------------------------------- | --------------------------------------------------------------- |
| [AGENTS.md](./AGENTS.md)（本篇）                  | 目录、边界、命令、测试、部署、红线                              |
| [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)            | v11 视觉基线：token / 间距 / 断点 / 卡片 / 表格 / 五态 / 长文本 |
| [README.md](./README.md)                          | 项目功能、本地开发、目录、协议                                  |
| [DEPLOYMENT.md](./DEPLOYMENT.md)                  | 前端部署速览（随后端发布脚本；Nginx 由后端模板渲染）            |
| [CHANGELOG.md](./CHANGELOG.md)                    | 版本变更历史                                                    |
| 后端仓 `docs/架构重构/附录/J-前端信息架构清单.md` | 43 路由页 / 13 feature / 守卫 / 权限 / API 对齐（目标口径）     |
| 后端仓 `docs/架构重构/08-业务规则与流程规格.md`   | 权限矩阵 / 指标 / 流程 / API 资源                               |
