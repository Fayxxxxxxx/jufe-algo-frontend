<template>
  <section class="page">
    <PageHeader :crumbs="crumbs" />

    <p class="lede" data-testid="userscript-scope">
      只有<strong>洛谷</strong>和<strong>QOJ</strong>的提交记录需要插件同步；其他 OJ
      绑定账号后由平台自动抓取，不用装插件。
    </p>

    <section class="card" data-testid="userscript-steps">
      <div class="card-h">
        <div class="card-t">三步装好</div>
        <div class="card-s">按顺序做完即可，做过的可以跳过</div>
      </div>
      <div class="card-b">
        <ol class="steps">
          <li class="step" data-testid="userscript-step-1">
            <span class="no" aria-hidden="true">1</span>
            <div class="step-body">
              <h3>安装 Tampermonkey</h3>
              <p>
                在 Chrome 或 Edge 安装 Tampermonkey 扩展（中文名「篡改猴」）：
                <a
                  href="https://chromewebstore.google.com/detail/dhdgffkkebhmkfjojejmpbldmpobfkfo"
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="userscript-chrome-link"
                  >Chrome 应用商店</a
                >
                ·
                <a
                  href="https://microsoftedge.microsoft.com/addons/detail/iikmkjmpaadaobahmlepeloendndfphd"
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="userscript-edge-link"
                  >Edge 加载项</a
                >。
              </p>
            </div>
          </li>

          <li class="step" data-testid="userscript-step-2">
            <span class="no" aria-hidden="true">2</span>
            <div class="step-body">
              <h3>安装同步脚本</h3>
              <p>点下面的按钮，Tampermonkey 会弹出安装页，确认安装即可。</p>
              <div class="step-cta">
                <AppButton
                  variant="primary"
                  size="lg"
                  block
                  data-testid="userscript-install"
                  @click="installScript"
                >
                  安装同步脚本
                </AppButton>
              </div>
              <p>
                按钮没反应？<a :href="DOWNLOAD_PATH" data-testid="userscript-download-link"
                  >直接打开安装链接</a
                >。
              </p>
            </div>
          </li>

          <li class="step" data-testid="userscript-step-3">
            <span class="no" aria-hidden="true">3</span>
            <div class="step-body">
              <h3>回本站完成授权</h3>
              <p>
                登录后打开
                <a href="/me/oj" data-testid="userscript-oj-link">「OJ 绑定与同步」</a
                >，绑定你的洛谷 / QOJ 用户名，再按页面提示完成授权。之后打开这两个 OJ，
                插件会自动同步提交记录。
              </p>
            </div>
          </li>
        </ol>
      </div>
    </section>

    <p class="trust" data-testid="userscript-trust">
      插件不读取你的 Cookie 和密码，只上报提交记录。
    </p>

    <section class="card folds" data-testid="userscript-faq">
      <div class="fold" :class="{ open: faqOpen }">
        <button
          class="fold-h"
          type="button"
          :aria-expanded="faqOpen"
          aria-controls="userscript-faq-body"
          data-testid="userscript-faq-toggle"
          @click="faqOpen = !faqOpen"
        >
          <span class="card-t">授权失败怎么办</span>
          <span class="chev" aria-hidden="true">▾</span>
        </button>
        <div id="userscript-faq-body" class="fold-b">
          <ul class="faq">
            <li><strong>提示「授权已过期」</strong>：回到「OJ 绑定与同步」重新发起一次授权。</li>
            <li><strong>提示「脚本版本过旧」</strong>：回到第 2 步重新安装脚本，覆盖安装即可。</li>
            <li><strong>提示「操作太频繁」</strong>：等几分钟再试，别连续点授权。</li>
          </ul>
        </div>
      </div>
    </section>
  </section>
</template>

<script setup lang="ts">
/**
 * 插件安装说明（P09）：面向学生的「照着做」三步安装页。
 *
 * - 页面不发起任何 API 请求，纯静态说明；
 * - 安装地址用站内相对路径常量，不写死域名 / IP；
 * - 不展示版本、协议与实现细节：学生只需要知道装什么、点哪里。
 */
import { ref } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import PageHeader from "@/shared/ui/PageHeader.vue"
import { USERSCRIPT_DOWNLOAD_PATH as DOWNLOAD_PATH } from "@/shared/utils/userscript"

const crumbs = [{ label: "插件安装说明" }]

const faqOpen = ref(false)

/** 直接打开 .user.js：Tampermonkey 会接管并弹出安装页。 */
const installScript = (): void => {
  const link = document.createElement("a")
  link.href = DOWNLOAD_PATH
  link.rel = "noopener"
  link.click()
}
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 760px;
}
.lede {
  margin: 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--ink-2);
}
.lede strong {
  color: var(--ink);
  font-weight: var(--fw-bold);
}
.steps {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
}
.step {
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr);
  gap: 12px;
  padding: 16px 0;
}
.step + .step {
  border-top: 1px solid var(--line-soft);
}
.step:last-child {
  padding-bottom: 4px;
}
.no {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--card-2);
  color: var(--ink-2);
  font-size: 13px;
  font-weight: var(--fw-bold);
}
.step-body {
  min-width: 0;
}
.step-body h3 {
  margin: 4px 0 8px;
  font-size: 14px;
  line-height: 20px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}
.step-body p {
  margin: 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--ink-2);
}
.step-cta {
  margin: 12px 0 8px;
}
.trust {
  margin: 0;
  padding: 12px 16px;
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--card-2);
  color: var(--ink-2);
  font-size: 13px;
  line-height: 20px;
}
.faq {
  margin: 0;
  padding: 0 0 0 20px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.faq strong {
  color: var(--ink);
  font-weight: var(--fw-medium);
}
</style>
