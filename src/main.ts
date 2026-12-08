/**
 * 应用入口（F01/F03/F04/F07）：组合根。
 *
 * 顺序（与后端 cmd/server 一致的思路：显式构造，不用 init/全局单例）：
 *   pinia → query provider → 主题引导 → 路由守卫（内部用 auth store）→ 挂载
 * 图标：共享五态组件（Empty/Error/NoPermission）沿用 FontAwesome 图标，
 * 这里只按需注册用到的 5 个 solid 图标（不做 v1 的全量注册）。
 */
import { createApp } from "vue"
import { library } from "@fortawesome/fontawesome-svg-core"
import { FontAwesomeIcon } from "@fortawesome/vue-fontawesome"
import {
  faCircleExclamation,
  faInbox,
  faLock,
  faMagnifyingGlass,
  faTrophy,
} from "@fortawesome/free-solid-svg-icons"
import { createPinia } from "pinia"
import { VueQueryPlugin } from "@tanstack/vue-query"

import App from "./App.vue"
import router from "@/app/router"
import { installAuthClientHooks } from "@/shared/stores/auth"

import "./assets/css/theme.css"
import "./assets/css/design-system.css"
import "./assets/css/table.css"
import "./assets/css/navagation.css"

// 只注册共享五态组件用到的图标（按需，避免全量引入）
library.add(faCircleExclamation, faInbox, faLock, faMagnifyingGlass, faTrophy)

const pinia = createPinia()
const app = createApp(App)

app.component("font-awesome-icon", FontAwesomeIcon)
app.use(pinia)

// 服务端状态（vue-query）：默认不重试 401/4xx，窗口重新聚焦时刷新
app.use(VueQueryPlugin, {
  queryClientConfig: {
    defaultOptions: {
      queries: {
        retry: (failureCount, error) => {
          const status = (error as { status?: number } | null)?.status ?? 0
          if (status >= 400 && status < 500) return false
          return failureCount < 2
        },
        staleTime: 30_000,
        refetchOnWindowFocus: true,
      },
    },
  },
})

// 把 401 → /login 的行为接到 client 上（必须早于首次请求）
installAuthClientHooks((problem) => {
  const current = router.currentRoute.value
  if (current.name === "Login") return
  void router.push({
    path: "/login",
    query: { redirect: current.fullPath, reason: problem.code },
  })
})

app.use(router)
app.mount("#app")
