#!/usr/bin/env bash
# =============================================================================
# deploy/scripts/build-frontend.sh — 构建前端 dist（本仓在部署链里的唯一职责）
#
# 部署拓扑：后端 deploy/scripts/deploy-release.sh 在 FRONTEND_DIR 里调用本脚本，
# 本脚本只把 dist 构建出来；Nginx 站点 / snippet / problem JSON 由后端仓
# deploy/nginx/ + render-nginx.sh 统一渲染。
#
# 旧的 v1 资产（deploy/nginx/locations.inc、wust-algo-*.conf.tpl、deploy/.env.example、
# deploy-frontend.sh 里的 Nginx 安装/reload）已删除：它们与后端 greenfield v2 模板
# 重复实现，且 locations.inc 还在拼 /v1（greenfield 是 /api/ 直通、不改写路径）。
#
# 约束：不 sudo、不碰 /etc/nginx、不装 systemd；在哪个目录构建就落哪个目录的 dist。
# 依赖：Node 22（.nvmrc）+ npm。
# =============================================================================
set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo_dir="$(cd "${script_dir}/../.." && pwd)"
cd "${repo_dir}" || exit 1

for command_name in node npm; do
  if ! command -v "${command_name}" >/dev/null 2>&1; then
    echo "ERROR: missing required command: ${command_name}（需要 Node 22 / npm）" >&2
    exit 1
  fi
done

case "$(node -v)" in
  v22.*) ;;
  *)
    echo "ERROR: 期望 Node v22.x（.nvmrc），实际 $(node -v)" >&2
    exit 1
    ;;
esac

echo "Installing frontend dependencies (npm ci)..."
npm ci --include=dev --no-audit

echo "Building frontend dist..."
npm run build

if [[ ! -s dist/index.html ]]; then
  echo "ERROR: build finished but dist/index.html is missing/empty" >&2
  exit 1
fi

# 部署机上 dist 之后不再需要构建期依赖；发布脚本只备份 / 回滚 dist。
rm -rf node_modules

echo "frontend dist ready: ${repo_dir}/dist"
