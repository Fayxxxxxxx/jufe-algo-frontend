/**
 * features/home 公共出口（pages 只允许 import 本文件）。
 *
 * 首页 = 四张可编排卡片 + 一条新手引导：
 * - 顺序只在 pages/home/HomePage.vue 的数组里维护（挪一行即换序）；
 * - 每张卡在自己的目录里完成取数与五态，页面不发任何请求。
 */
export { default as DashboardCard } from "./dashboard/DashboardCard.vue"
export { default as AnnouncementsCard } from "./announcements/AnnouncementsCard.vue"
export { default as RecentSubmissionsCard } from "./submissions/RecentSubmissionsCard.vue"
export { default as RecentContestsCard } from "./contests/RecentContestsCard.vue"
export { default as HomeOnboarding } from "./onboarding/OnboardingBar.vue"
export { ONBOARDING_DISMISSED_KEY, useOnboarding } from "./onboarding/useOnboarding"
export { fetchDashboardMetrics, type DashboardMetrics } from "./dashboard/api"
export { useDashboard } from "./dashboard/useDashboard"
export { fetchLatestBulletins, LATEST_BULLETIN_LIMIT } from "./announcements/api"
export { useAnnouncements } from "./announcements/useAnnouncements"
export {
  fetchRecentSubmissions,
  RECENT_SUBMISSION_LIMIT,
  type RecentSubmissions,
} from "./submissions/api"
export { useRecentSubmissions } from "./submissions/useRecentSubmissions"
export { fetchRecentContests, RECENT_CONTEST_LIMIT } from "./contests/api"
export { useRecentContests } from "./contests/useRecentContests"
