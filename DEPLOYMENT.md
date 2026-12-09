# 前端部署速览（greenfield）

> 完整服务器部署 / 备份恢复 / 排障看后端仓 `DEPLOYMENT.md`、`OPERATIONS.md`、`deploy/QUICKSTART.md`；本地开发看 [README.md](./README.md)。

## 线上怎么跑

- 前端构建产物 `dist/` 由 Nginx 静态托管，Vue Router history 回退用 `try_files $uri /index.html`。
- 所有 `/api/*` 由 Nginx **原样**反代到本机 `jufe-algo`（`127.0.0.1:8000`，**不拼 /v1、不改写路径**）。
- 登录态是 HttpOnly Cookie（`jufe_sid`），生产必须 HTTPS（当前为 IP 证书）。
- **没有 Redis**：会话、作业队列都在 PostgreSQL（scs + River）。

## 部署方式（唯一）

前端**不单独发版**：由后端仓库的发布脚本一起构建、发布、回滚。

```bash
cd /opt/jufe-algo/tracker
git pull
cd /opt/jufe-algo/frontend && git pull
cd /opt/jufe-algo/tracker
bash deploy/scripts/preflight.sh
bash deploy/scripts/deploy-release.sh
```

- 发布脚本：构建后端二进制 → `migrate`（幂等）→ 构建前端 `dist` → 渲染 Nginx（后端仓库 `deploy/nginx/` 模板）→ 重启服务 → 探活 `/healthz`（200 + status=ok）。
- Nginx 站点与 `/api/` 规则由后端模板渲染，**不要上服务器手改 `/etc/nginx`**；前端仓库 `deploy/` 只保留 `scripts/build-frontend.sh`（只构建 `dist`，不安装 Nginx、不碰 `deploy/.env`）。
- `dist/` 与上一版 Nginx 配置由 `deploy-release.sh` 备份；发布失败自动恢复文件级备份（不承诺回滚数据库/旧版本）。

## 环境与构建

- Node.js **22.12+**（`engines >=22.12 <23`，`.nvmrc` = 22.23.5）；CI 固定 Node 22。
- `npm ci` → `npm run build`（type-check + build-only）；生成物 `src/api/gen/types.ts` 必须与后端 OpenAPI 一致（CI 会查 `gen:api` diff）。
- 油猴脚本随前端构建（`packages/userscript/`），静态发布到 `/userscript/`。

## 发布后自检

- `curl -fsS http://127.0.0.1:8000/healthz` → 200 且 JSON `status=ok`（看 status，不只看 db）。
- 经 Nginx：`GET /api/auth/session` → 401 `application/problem+json`；未知 `/api/*` → 401 problem（默认登录门先于路由，不泄露存在性）；`/healthz` 外网应为 404（仅本机）。
- 浏览器强刷 + 三主题各看一页；`/dashboard` 仅管理员可达。

## 硬提醒

- 别上服务器手改 `/etc/nginx`、部署脚本或 systemd，一切改仓库模板再发布。
- 后端 `deploy/.env` / `conf/.env` 没进 git，千万别 `rm -rf` 服务器上的代码目录。
- 安全组只留 22/80/443；后端、数据库、metrics 只监听 `127.0.0.1`。
