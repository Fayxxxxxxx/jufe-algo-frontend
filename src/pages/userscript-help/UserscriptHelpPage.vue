<template>
  <section class="page">
    <header class="page-h">
      <div>
        <h1 class="h1">插件安装说明</h1>
        <p class="sub">洛谷 / QOJ 只能通过浏览器插件在本人登录态下同步（服务端不抓这两家）。</p>
      </div>
      <div class="acts">
        <AppButton size="sm" data-testid="userscript-oj-link" @click="goOj">去 OJ 绑定</AppButton>
        <AppButton size="sm" variant="primary" @click="goAuthorize">打开授权页</AppButton>
      </div>
    </header>

    <div class="grid">
      <section class="card" data-testid="userscript-version-card">
        <div class="card-h">
          <div class="card-t">版本与协议要求</div>
          <div class="card-s">版本不一致会被服务端 426 拒绝，请先升级插件</div>
        </div>
        <div class="card-b">
          <dl class="kv">
            <dt>脚本源码版本</dt>
            <dd class="num">{{ SOURCE_VERSION }}</dd>
            <dt>公开安装包</dt>
            <dd class="num">{{ PUBLIC_VERSION }}（旧协议 oracle，待发布覆盖）</dd>
            <dt>新协议最低版本</dt>
            <dd class="num">{{ MIN_VERSION }}（0.1.5 无法完成新协议授权）</dd>
            <dt>插件协议版本</dt>
            <dd class="num">{{ PROTOCOL_VERSION }}</dd>
            <dt>支持平台</dt>
            <dd>
              <span v-for="item in USERSCRIPT_PLATFORMS" :key="item.key" class="pf">
                <span class="badge other">{{ item.label }}</span>
                <span class="mono">{{ item.hosts }}</span>
              </span>
            </dd>
          </dl>
          <p class="note">
            安装/更新地址（站内相对路径，不写死 IP）：<code>{{ DOWNLOAD_PATH }}</code> ·
            元数据：<code>{{ META_PATH }}</code>
          </p>
        </div>
      </section>

      <section class="card" data-testid="userscript-steps-card">
        <div class="card-h">
          <div class="card-t">安装与授权步骤</div>
          <div class="card-s">全程不读取本站 Cookie，也不保存登录密码</div>
        </div>
        <div class="card-b">
          <ol class="steps">
            <li>在 Chrome/Edge 安装 Tampermonkey（或兼容的用户脚本管理器）。</li>
            <li>打开上面的安装地址，确认脚本 @match 只包含洛谷与 QOJ。</li>
            <li>登录本站，在「我的 → OJ 绑定」里绑定洛谷 / QOJ 用户名。</li>
            <li>
              点本站的「插件授权」页（或插件面板的「授权」按钮），在弹窗中确认后回到 OJ 页面同步。
            </li>
            <li>首次同步会校验 OJ 当前登录账号与授权账号一致；不一致会终止并提示。</li>
          </ol>
        </div>
      </section>
    </div>

    <section class="card" data-testid="userscript-security-card">
      <div class="card-h">
        <div class="card-t">隐私与安全边界</div>
        <div class="card-s">08 §2.8 / §2.9 的硬约束</div>
      </div>
      <div class="card-b">
        <ul class="rules">
          <li>插件不读取、不写入本站或 OJ 的 Cookie；授权走一次性 claim code + PKCE。</li>
          <li>device token 只存在脚本管理器（GM）存储里，会话 token 只在内存，30 分钟过期。</li>
          <li>claim code / token 明文不打印到控制台，也不进入任何前端持久化。</li>
          <li>API 基址由构建时注入，可用脚本设置项覆盖；页面与脚本都不写死 IP。</li>
          <li>同步只上报洛谷 / QOJ 的提交记录，不抓取题面、代码或账号密码。</li>
        </ul>
        <p class="note">
          遇到 401 请重新授权；426 表示协议/版本过旧，请升级插件；429 按提示稍后再试。
        </p>
      </div>
    </section>
  </section>
</template>

<script setup lang="ts">
/**
 * 插件安装说明（P09）：静态页 + 版本/协议要求。
 *
 * - 页面不发起任何 API 请求（J §5：P09 无依赖资源）；
 * - 版本常量来自 shared/utils/userscript.ts，并用单测与 packages/userscript 锁死；
 * - 下载地址用站内相对路径，不写死 IP/域名（08 §2.9-6 部署可迁移）。
 */
import { useRouter } from "vue-router"
import AppButton from "@/shared/ui/AppButton.vue"
import {
  USERSCRIPT_DOWNLOAD_PATH as DOWNLOAD_PATH,
  USERSCRIPT_META_PATH as META_PATH,
  USERSCRIPT_MIN_SUPPORTED_VERSION as MIN_VERSION,
  USERSCRIPT_PLATFORMS,
  USERSCRIPT_PROTOCOL_VERSION as PROTOCOL_VERSION,
  USERSCRIPT_PUBLIC_VERSION as PUBLIC_VERSION,
  USERSCRIPT_SOURCE_VERSION as SOURCE_VERSION,
} from "@/shared/utils/userscript"

const router = useRouter()
const goOj = (): void => {
  void router.push("/me/oj")
}
const goAuthorize = (): void => {
  void router.push("/plugin/authorize")
}
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 1040px;
}
.page-h {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.h1 {
  margin: 0 0 4px;
  font-size: 20px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}
.sub {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
.acts {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}
.kv {
  display: grid;
  grid-template-columns: 130px minmax(0, 1fr);
  gap: 8px 12px;
  margin: 0;
  font-size: 13px;
}
.kv dt {
  color: var(--ink-3);
}
.kv dd {
  margin: 0;
  min-width: 0;
  color: var(--ink);
  overflow-wrap: anywhere;
}
.pf {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-right: 12px;
}
.mono {
  font-family: var(--mono);
  font-size: 12px;
}
.steps,
.rules {
  margin: 0;
  padding-left: 20px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 13px;
  line-height: 20px;
  color: var(--ink-2);
}
.note {
  margin: 12px 0 0;
  font-size: 12px;
  color: var(--ink-2);
  overflow-wrap: anywhere;
}
code {
  font-family: var(--mono);
  font-size: 12px;
  color: var(--ink);
  overflow-wrap: anywhere;
}
@media (max-width: 1024px) {
  .grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 640px) {
  .kv {
    grid-template-columns: 108px minmax(0, 1fr);
  }
}
</style>
