# packages/userscript

洛谷 / QOJ 浏览器油猴脚本（JUFE Algo 提交同步）的源码与构建。

**当前进度（2026-12-08，W3d-08 前半段）**：协议层已入仓，面板 UI 与 GM_* 逻辑在下一块。
本包现在产出的是「带完整 banner 的 IIFE + 协议客户端」，**不含任何自动化行为**——
加载后不连网、不写存储、不碰 DOM，只装配一个协议客户端（见 `src/index.ts`）。

## 目录

| 文件              | 作用                                                                                            |
| ----------------- | ----------------------------------------------------------------------------------------------- |
| `src/protocol.ts` | 纯 HTTP 客户端：claim / token / sync-sessions / pages / status + 中文错误映射 + digest 计算     |
| `src/config.ts`   | 构建期注入的 `DEFAULT_API_ORIGIN` / `USERSCRIPT_VERSION`（由 build.mjs 的 esbuild define 注入） |
| `src/index.ts`    | IIFE 入口：装配协议客户端（`bootstrap()`），UI/GM_* 下一块接在这里                              |
| `build.mjs`       | esbuild 构建：banner 元数据 + 单文件 IIFE + 产物断言 + 版本闸门                                 |
| `package.json`    | `version` 与 `userscript.apiOrigin` 是**单一配置源**（banner 与运行时共用）                     |

## 命令

```bash
# 默认：只写 packages/userscript/dist/，绝不改动 public 产物
node packages/userscript/build.mjs

# CI / 本地自检：构建 + 断言，不落盘、不碰 public
node packages/userscript/build.mjs --check

# 发布：覆盖 public/userscript/ 的 .user.js 与 .meta.js（需先 bump 版本）
node packages/userscript/build.mjs --release
```

本机 Node 22 在仓库外：`<workspace>/.tmp/w0-smoke/node22/node.exe`（`engines: >=22.12 <23`）。

### 为什么默认不写 public

`public/userscript/jufe-algo-sync.user.js`（101KB、@version 0.1.5）是 W0-08 源码考古后**唯一保留的行为 oracle**：
旧脚本源码从未进过 git，只能拿产物当参照。在 UI/GM_* 补齐并在真实浏览器（洛谷 + QOJ）验通之前，
默认构建一律留在 `packages/userscript/dist/`（该目录被 `dist` 规则 gitignore）。

`--release` 才会覆盖 public 产物，并且有两道闸：

1. 现有 public 产物必须仍是 IIFE + 带 `@version`（防止把 oracle 写坏后继续发版）；
2. `package.json` 的 version **必须大于** public 产物现有 `@version`（否则已安装用户不会收到更新）。

### 构建断言（`--check` 与真实构建都会跑）

- 产物以 `// ==UserScript==` 开头，含 `@version <package.json version>`
- 是 IIFE（`(() => {`），没有 ESM `import/export` 残留
- 含 `/api/plugin/claims`、`/api/plugin/tokens`、`/api/plugin/sync-sessions`、`X-Plugin-Protocol-Version`
- 含注入的 API 基址
- 产物里没有 `localStorage.*Item` 读写、没有 `document.cookie =` 写入

## 协议层（`src/protocol.ts`）

契约源：后端 `juxfe-algo-backend/api/openapi/public.yaml` 的 `/api/plugin/*`、
前端生成类型 `src/api/gen/types.ts` 的 `Plugin*` 段、业务规格 `docs/架构重构/08-§2.8/§2.9`。

| 方法                | HTTP                                        | Header                              | 备注                                                                                       |
| ------------------- | ------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------ |
| `claim`             | `POST /api/plugin/claims`                   | 协议版本                            | body `{claim_code}`；200 一次性 `plugin_code`                                              |
| `exchangeToken`     | `POST /api/plugin/tokens`                   | 协议版本                            | body `{code, code_verifier, client_kind, client_version, risk_version?}`；200 device token |
| `createSyncSession` | `POST /api/plugin/sync-sessions`            | 协议版本 + `X-Plugin-Token`         | 201 新建 / 200 重放；返回 `replayed` 与 `Location`                                         |
| `submitPage`        | `POST /api/plugin/sync-sessions/{id}/pages` | 协议版本 + `X-Plugin-Session-Token` | 重复页返回 `duplicated=true`                                                               |
| `getSyncSession`    | `GET /api/plugin/sync-sessions/{id}`        | 协议版本 + `X-Plugin-Session-Token` | 完成后可幂等读取                                                                           |

三个头固定带 `X-Plugin-Protocol-Version: 1`（`PLUGIN_PROTOCOL_VERSION`，可配置）。

### 红线

- **不读 Cookie、不写 Cookie**：`/api/plugin/*` 是公开接口，请求一律 `credentials: "omit"`。
- **不写 localStorage**：device token 的持久化由下一块的 `GM_setValue/GM_getValue` 负责；
  会话 token（30 分钟 TTL）只放内存。
- **不打日志**：claim_code / plugin_code / device token 明文不落 console、不进错误消息。

### 错误映射（401 / 409 / 422 / 426 / 429 → 中文）

失败统一抛 `PluginApiError`，`message` 是可直接展示的中文（`toUserMessage()` 兜底）：

- 优先用服务端 `problem.detail`（后端本来就是面向用户的中文），前置动作名（如「创建同步会话失败：…」）
- 无 detail 时按状态码给中文兜底；401 引导重新授权、426 引导升级插件、429 带 `Retry-After` 秒数
- `status` / `code` / `traceId` / `retryAfterSeconds` 保留给 UI 分支
- **409 + `SYNC_RESTART_EXCEEDED`**：固定提示「同步重启次数已达上限…请稍后再试」，可用
  `isSyncRestartExceeded(error)` 判定；此时必须终止同步，**不自动重试**

### 分页 digest（服务端逐字节复核，不一致会触发重扫/422）

`computePageDigest(records)` 的输出是**小写 hex SHA-256**，输入是 UTF-8 字符串：

```text
按 records 顺序，每条记录输出：
  external_submit_id + U+001F + problem_key + U+001F + verdict + U+001F + String(Date.parse(submitted_at))
记录之间用 U+001E 连接，最后不加分隔符。
```

可选字段（`problem_name` / `language` / `contest_id` / `solved`）**不参与** digest。
`submitPage` 不传 `digest` 时由本层按上述口径计算；传了则只做格式校验（重扫/重放需要复用同一摘要）。

### 同步语义（客户端流程下一块实现，规则先记在这里）

1. `POST sync-sessions` 新建 = 201、同 `request_id` 重放/断点恢复 = 200；`expected_page` 是续传起点。
2. 分页 **1-based**；每页之后看 `receipt.next_expected_page` 继续，`completed=true` 即结束。
3. `next_expected_page === 1` 且本次 `page > 1` → 服务端判定页面内容变化，**从第 1 页重扫**
   （最多 3 次重启，`PLUGIN_MAX_SYNC_RESTARTS`）。
4. 收到 409 + `SYNC_RESTART_EXCEEDED` → 立即终止并提示稍后再试。
5. 同一平台 start 有 **5 分钟冷却**（409），冷却中提示「稍后再试」，不要自动狂点。
6. 触发平台风控/人机验证时**不自动重试**，需学生先在平台手动完成验证。
7. 会话 30 分钟 TTL；中断后重新点「同步」从服务端 `expected_page` 继续。
8. 自动同步间隔 0~12 小时（默认 6，0=关闭）且仅在平台页面打开时生效；QOJ 首次同步自动建绑
   但必须校验「当前登录账号 == 授权确认账号」，不一致提示且**不写数据**。

## 未决 / 下一块

- **UI 与 GM_***：面板、`GM_getValue/GM_setValue/GM_deleteValue`、`GM_xmlhttpRequest` 适配的 `fetchImpl`。
- **授权页交互**：打开 `/plugin/authorize`（旧 `/plugin/sync/authorize` 已作废）、claim-code 轮询（约 1.5s）、
  PKCE verifier 生成（S256 / 43~128）与本地保存策略。
- **`risk_version` 口径**：本层支持传但不默认上报，由授权页 `POST /api/plugin-authorizations` 记录；
  是否让脚本也带上，随授权页交互一起定。
- **版本闸门**：`package.json` 现在是 `0.2.0`（协议从旧 GET 端点切到 `/api/plugin/*`，需要一次 minor）；
  W3d-08 末尾可再决定最低支持版本与提示文案。
- **服务端 digest 实现**：后端 `internal/oji` 的同步分页（W3d slice B）尚未落地，
  本层按上述契约实现；后端上线后需用真实会话回归一次。
- **CI**：目前 `npm run lint/format:check/test/build` 不覆盖本包；建议在 CI 加一行
  `node packages/userscript/build.mjs --check`（本块未改 CI，属于仓库级调整）。
- **发布**：`--release` 会覆盖行为 oracle，需等真实浏览器授权 + 同步全链路验通后再执行。
