/**
 * 路由与守卫（F03；依据 00 §6 / 附录 J / 08 §0.1）。
 *
 * 分层：src/app 负责入口与守卫，src/pages 只做路由级编排，features 提供数据与组件。
 * 守卫口径：
 * - meta.public：仅 /login、/register；其余要求会话已初始化且已登录。
 * - meta.requiresRole：staff = 助教/管理员/教师；admin = 仅管理员。
 * - 不满足 → /403（显式页，不静默回首页）；未登录 → /login?redirect=<站内路径>。
 */
import { createRouter, createWebHistory, type RouteRecordRaw, type RouterHistory } from "vue-router"
import { useAuthStore, safeRedirect, LOGIN_PATH, PROFILE_PATH } from "@/shared/stores/auth"

declare module "vue-router" {
  interface RouteMeta {
    /** 公开页（不需要会话） */
    public?: boolean
    /** 角色要求：staff（助教/管理员/教师）或 admin（仅管理员） */
    requiresRole?: "staff" | "admin"
    /** 后台页专用守卫：非管理员直接 403 页（不静默回首页，08 §2.19） */
    adminGuard?: boolean
    /** 顶栏标题（壳的文案唯一来源） */
    title?: string
    /** 顶栏副标题 */
    subtitle?: string
  }
}

/** 页面按目录懒加载（pages 下每个目录一个路由级页面） */
export const routes: RouteRecordRaw[] = [
  {
    path: "/",
    name: "Home",
    component: () => import("@/pages/home/HomePage.vue"),
    meta: { title: "主页", subtitle: "今天也来刷两题吧" },
  },
  {
    path: "/login",
    name: "Login",
    component: () => import("@/pages/login/LoginPage.vue"),
    meta: { public: true, title: "登录", subtitle: "" },
  },
  {
    path: "/register",
    name: "Register",
    component: () => import("@/pages/register/RegisterPage.vue"),
    meta: { public: true, title: "注册", subtitle: "" },
  },
  {
    path: PROFILE_PATH,
    name: "Profile",
    component: () => import("@/pages/me/ProfilePage.vue"),
    meta: { title: "我的资料", subtitle: "账号 · 学籍 · 密码" },
  },
  {
    path: "/me/oj",
    name: "MeOj",
    component: () => import("@/pages/me/oj/MeOjPage.vue"),
    meta: { title: "OJ 绑定与同步", subtitle: "绑定 · 同步进度 · 插件授权" },
  },
  {
    path: "/me/exports",
    name: "MyExports",
    component: () => import("@/pages/exports/MyExportsPage.vue"),
    meta: { title: "我的导出", subtitle: "异步生成 · 24 小时有效 · 游标加载更多" },
  },
  {
    path: "/plugin/authorize",
    name: "PluginAuthorize",
    component: () => import("@/pages/plugin-authorize/PluginAuthorizePage.vue"),
    meta: { title: "插件授权", subtitle: "洛谷 / QOJ 同步授权" },
  },
  {
    path: "/rank",
    name: "Rank",
    component: () => import("@/pages/rank/RankPage.vue"),
    meta: { title: "排行榜", subtitle: "全站 / 班级 / 团队 · 生涯 / 本周" },
  },
  {
    path: "/classes/:id",
    name: "ClassDetail",
    component: () => import("@/pages/class-detail/ClassDetailPage.vue"),
    meta: { title: "班级详情", subtitle: "成员榜 · 365 天日 AC · 本班团队" },
  },
  {
    path: "/contests",
    name: "Contests",
    component: () => import("@/pages/contests/ContestsPage.vue"),
    meta: { title: "比赛", subtitle: "我的比赛与站内榜" },
  },
  {
    path: "/contests/:id",
    name: "ContestDetail",
    component: () => import("@/pages/contests/ContestDetailPage.vue"),
    meta: { title: "比赛站内榜", subtitle: "每题 AC 人数 · 个人 AC · 排名" },
  },
  {
    path: "/contest-calendar",
    name: "ContestCalendar",
    component: () => import("@/pages/contest-calendar/ContestCalendarPage.vue"),
    meta: { title: "比赛赛历", subtitle: "近 7 天 ~ 未来 30 天" },
  },
  /* ---- 文化（P23~P27）：静态段在前，动态段 /culture/:id 放最后 ---- */
  {
    path: "/culture",
    name: "CultureList",
    component: () => import("@/pages/culture/CultureListPage.vue"),
    meta: { title: "文化天地", subtitle: "新闻活动 · 题解心得 · 图集照片 · 社团介绍" },
  },
  {
    path: "/culture/new",
    name: "CultureNew",
    component: () => import("@/pages/culture/CultureEditorPage.vue"),
    meta: { title: "文化投稿", subtitle: "Markdown 正文 · 标签 · 封面图" },
  },
  {
    path: "/culture/review",
    name: "CultureReview",
    component: () => import("@/pages/culture/CultureReviewPage.vue"),
    meta: {
      requiresRole: "staff",
      title: "文化审核",
      subtitle: "待审核投稿 · 通过即发布 · 驳回需理由",
    },
  },
  {
    path: "/culture/honors",
    name: "HonorWall",
    component: () => import("@/pages/culture/HonorWallPage.vue"),
    meta: { title: "荣誉墙", subtitle: "赛事 · 奖项 · 获奖成员 · 证书" },
  },
  {
    path: "/culture/:id",
    name: "CultureDetail",
    component: () => import("@/pages/culture/CultureDetailPage.vue"),
    meta: { title: "文化详情", subtitle: "Markdown 正文 · 点赞 · 收藏" },
  },
  {
    path: "/culture/:id/edit",
    name: "CultureEdit",
    component: () => import("@/pages/culture/CultureEditorPage.vue"),
    meta: { title: "编辑文章", subtitle: "修改后重新提交审核" },
  },

  /* ---- 内容（P28/P29）：/bulletins/new 必须在 /bulletins/:id 之前 ---- */
  {
    path: "/bulletins",
    name: "BulletinList",
    component: () => import("@/pages/content/bulletins/BulletinListPage.vue"),
    meta: { title: "公告", subtitle: "置顶优先 · 点开查看 Markdown 全文" },
  },
  {
    path: "/bulletins/new",
    name: "BulletinNew",
    component: () => import("@/pages/content/bulletins/BulletinEditorPage.vue"),
    meta: {
      requiresRole: "staff",
      title: "发布公告",
      subtitle: "Markdown 正文 · 发布后全员可见",
    },
  },
  {
    path: "/bulletins/:id",
    name: "BulletinDetail",
    component: () => import("@/pages/content/bulletins/BulletinDetailPage.vue"),
    meta: { title: "公告详情", subtitle: "作者 · 时间 · Markdown 全文" },
  },
  {
    path: "/bulletins/:id/edit",
    name: "BulletinEdit",
    component: () => import("@/pages/content/bulletins/BulletinEditorPage.vue"),
    meta: {
      requiresRole: "staff",
      title: "编辑公告",
      subtitle: "修改标题与 Markdown 正文",
    },
  },
  {
    path: "/messages",
    name: "Messages",
    component: () => import("@/pages/content/messages/MessagesPage.vue"),
    meta: { title: "私信", subtitle: "会话列表 · 进入自动已读 · 游标翻页" },
  },
  {
    path: "/messages/notifications",
    name: "Notifications",
    component: () => import("@/pages/content/notifications/NotificationsPage.vue"),
    meta: { title: "消息中心", subtitle: "群发未读优先 · 点开自动已读" },
  },
  {
    path: "/broadcasts/new",
    name: "BroadcastCompose",
    component: () => import("@/pages/content/broadcasts/BroadcastComposePage.vue"),
    meta: {
      requiresRole: "staff",
      title: "发送群发",
      subtitle: "异步投递 · 在消息中心查看进度",
    },
  },

  {
    // 管理员的会话落地页：A01 后台首页尚未实现，先重定向到存在的后台页；
    // 非管理员由重定向目标 /admin/users 的 adminGuard 拦到 /403。
    path: "/dashboard",
    redirect: "/admin/users",
    meta: { adminGuard: true },
  },
  {
    path: "/tasks",
    name: "Tasks",
    component: () => import("@/pages/tasks/TasksPage.vue"),
    meta: { title: "任务", subtitle: "进行中 · 已归档 · 我创建的 / 我班 / 我队 / 个人" },
  },
  {
    path: "/tasks/new",
    name: "TaskNew",
    component: () => import("@/pages/tasks/TaskFormPage.vue"),
    meta: { title: "新建任务", subtitle: "对象 · 题项 · 粘贴解析" },
  },
  {
    path: "/tasks/:id/edit",
    name: "TaskEdit",
    component: () => import("@/pages/tasks/TaskFormPage.vue"),
    meta: { title: "修改任务", subtitle: "保存 = 旧任务归档 + 新建" },
  },
  {
    path: "/tasks/:id",
    name: "TaskDetail",
    component: () => import("@/pages/tasks/TaskDetailPage.vue"),
    meta: { title: "任务详情", subtitle: "状态 · 题项 · 统计 · 人工确认" },
  },
  {
    path: "/admin/tasks",
    name: "AdminTasks",
    component: () => import("@/pages/admin/tasks/AdminTasksPage.vue"),
    meta: { adminGuard: true, title: "任务管理", subtitle: "全部任务 · 归档 · 统计入口" },
  },
  {
    path: "/teams",
    name: "Teams",
    component: () => import("@/pages/teams/TeamsPage.vue"),
    meta: { title: "团队", subtitle: "一人一队 · 申请制入队 · 我的团队置顶" },
  },
  {
    path: "/teams/applications",
    name: "TeamApplications",
    component: () => import("@/pages/teams/TeamApplicationsPage.vue"),
    meta: { title: "入队申请", subtitle: "我的申请 · 组长待审批" },
  },
  {
    path: "/teams/:id",
    name: "TeamDetail",
    component: () => import("@/pages/teams/TeamDetailPage.vue"),
    meta: { title: "团队详情", subtitle: "成员 · 公告 · 统计 · 治理" },
  },
  {
    path: "/admin/teams",
    name: "AdminTeams",
    component: () => import("@/pages/admin/teams/AdminTeamsPage.vue"),
    meta: { adminGuard: true, title: "团队治理", subtitle: "全部团队 · 强制解散 · 移出成员" },
  },
  {
    path: "/admin/sync-jobs",
    name: "AdminSyncJobs",
    component: () => import("@/pages/admin/sync-jobs/AdminSyncJobsPage.vue"),
    meta: { adminGuard: true, title: "同步作业", subtitle: "触发 · 轮询 · 失败重试" },
  },
  {
    path: "/admin/users",
    name: "AdminUsers",
    component: () => import("@/pages/admin/users/AdminUsersPage.vue"),
    meta: { adminGuard: true, title: "用户管理", subtitle: "筛选 · 改角色状态 · 重置密码" },
  },
  {
    path: "/admin/teachers",
    name: "AdminTeachers",
    component: () => import("@/pages/admin/teachers/AdminTeachersPage.vue"),
    meta: { adminGuard: true, title: "教师账号", subtitle: "禁用/启用 · 重置密码" },
  },
  {
    path: "/admin/roster",
    name: "AdminRoster",
    component: () => import("@/pages/admin/roster/AdminRosterPage.vue"),
    meta: { adminGuard: true, title: "名单导入", subtitle: "上传 · 预览 diff · 提交" },
  },
  {
    path: "/admin/classes",
    name: "AdminClasses",
    component: () => import("@/pages/admin/classes/AdminClassesPage.vue"),
    meta: { adminGuard: true, title: "班级管理", subtitle: "新建 · 改名 · 归档 · 合并" },
  },
  {
    path: "/admin/operation-logs",
    name: "AdminOperationLogs",
    component: () => import("@/pages/admin/operation-logs/AdminOperationLogsPage.vue"),
    meta: { adminGuard: true, title: "操作日志", subtitle: "后台审计流水 · 只读" },
  },
  {
    path: "/admin/system-configs",
    name: "AdminSystemConfigs",
    component: () => import("@/pages/admin/system-configs/AdminSystemConfigsPage.vue"),
    meta: { adminGuard: true, title: "系统配置", subtitle: "按 key 维护 · 敏感值不回显" },
  },
  {
    path: "/403",
    name: "Forbidden",
    component: () => import("@/pages/forbidden/ForbiddenPage.vue"),
    meta: { title: "无权限", subtitle: "当前角色不能访问该页面" },
  },
  {
    path: "/:pathMatch(.*)*",
    name: "NotFound",
    component: () => import("@/pages/not-found/NotFoundPage.vue"),
    meta: { public: true, title: "页面不存在", subtitle: "404" },
  },
]

/**
 * 建路由实例并挂守卫（传入 history，测试可用内存 history 跑真实路由表）。
 * 生产用 createWebHistory，单测用 createMemoryHistory。
 */
export const createAppRouter = (history: RouterHistory) => {
  const router = createRouter({
    history,
    routes,
    scrollBehavior: () => ({ top: 0 }),
  })

  /** 全局前置守卫：会话恢复 → 登录校验 → 角色校验 */
  router.beforeEach(async (to) => {
    const auth = useAuthStore()
    const isPublic = to.meta.public === true

    // 公开页：已登录访问 /login 时回落地页（避免重复登录）
    if (isPublic) {
      if (to.name === "Login" || to.name === "Register") {
        await auth.ensureInitialized()
        if (auth.isLogin) {
          const { landingPathFor } = await import("@/shared/stores/auth")
          return { path: landingPathFor(auth.role) }
        }
      }
      return true
    }

    // 私有页：先恢复会话（并发去重，失败可重试）
    const loggedIn = await auth.ensureInitialized()
    if (!loggedIn) {
      return { path: LOGIN_PATH, query: { redirect: safeRedirect(to.fullPath) } }
    }

    // 初始/临时密码：除本页/403/404 外一律导向改密（08 §2.1 #6 的 403 FAILED_PRECONDITION 前置）
    if (
      auth.mustChangePassword &&
      to.name !== "Profile" &&
      to.name !== "Forbidden" &&
      to.name !== "NotFound"
    ) {
      return { path: PROFILE_PATH, query: { mustChange: "1" } }
    }

    // 后台守卫：非管理员 → /403 显式页（不静默回首页；后端仍会 403 二次校验）
    if (to.meta.adminGuard === true && !auth.isAdmin) {
      return { name: "Forbidden", query: { from: to.fullPath, reason: "admin" } }
    }

    // 角色守卫（后端仍会二次校验；前端只做显示/路由守卫 —— 08 §0.1 末句）
    if (to.meta.requiresRole === "admin" && !auth.isAdmin) {
      return { name: "Forbidden", query: { from: to.fullPath } }
    }
    if (to.meta.requiresRole === "staff" && !auth.isStaff) {
      return { name: "Forbidden", query: { from: to.fullPath } }
    }
    return true
  })

  /** 全局后置：设置文档标题（壳的 title 单一来源） */
  router.afterEach((to) => {
    const title = to.meta.title
    document.title = title ? `${title} · JUFE Algo` : "JUFE Algo"
  })

  return router
}

export const router = createAppRouter(createWebHistory(import.meta.env.BASE_URL))

export default router
