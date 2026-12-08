/**
 * 内容域单测 fixtures（公告 / 私信 / 群发）。
 *
 * 只放本域数据；problem+json 构造器复用 @/test/msw/handlers 的 problemResponse
 * （不往 src/test 里加东西：那是共享测试资产，属于其它切片的写域）。
 */

export const SELF_USER_ID = "01930000-0000-7000-8000-000000000001"
export const PEER_USER_ID = "01930000-0000-7000-8000-000000000702"

/* ---------------- 公告 ---------------- */

export const BULLETIN_ROW = {
  id: "01930000-0000-7000-8000-000000010001",
  title: "期末考试安排",
  is_pinned: true,
  author_id: SELF_USER_ID,
  author_name: "李老师",
  created_at: "2026-12-08T02:00:00Z",
  updated_at: "2026-12-08T02:00:00Z",
}

export const BULLETIN_ROW_OLD = {
  ...BULLETIN_ROW,
  id: "01930000-0000-7000-8000-000000010002",
  title: "上周训练总结",
  is_pinned: false,
  author_name: "王助教",
  created_at: "2026-12-01T02:30:00Z",
  updated_at: "2026-12-01T02:30:00Z",
}

/** 含 XSS 载荷的公告正文（marked + DOMPurify 必须清洗掉脚本/事件/伪协议） */
export const BULLETIN_DETAIL_XSS = {
  ...BULLETIN_ROW,
  content_md: [
    "# 安全公告",
    "",
    "正文里有 <script>alert('xss')</script> 和 <img src=x onerror=alert(1)>。",
    "",
    "[点我](javascript:alert(1))",
    "",
    "**加粗** 正常内容",
  ].join("\n"),
}

export const bulletinsPage = (
  items: Record<string, unknown>[] = [BULLETIN_ROW],
  next: string | null = null,
) => ({
  items,
  self: "/api/bulletins?limit=20",
  first: "/api/bulletins?limit=20",
  prev: null,
  next,
  last: next ?? "/api/bulletins?limit=20",
})

/* ---------------- 私信 ---------------- */

export const CONVERSATION_UNREAD = {
  id: "01930000-0000-7000-8000-000000020001",
  peer_user_id: PEER_USER_ID,
  peer_name: "李四",
  last_message_at: "2026-12-08T03:00:00Z",
  last_message_preview: "明天训练赛几点开始？",
  unread_count: 2,
  created_at: "2026-12-07T03:00:00Z",
}

export const CONVERSATION_READ = {
  ...CONVERSATION_UNREAD,
  id: "01930000-0000-7000-8000-000000020002",
  peer_user_id: "01930000-0000-7000-8000-000000000703",
  peer_name: "王五",
  last_message_preview: "收到",
  unread_count: 0,
}

export const conversationsPage = (
  items: Record<string, unknown>[] = [CONVERSATION_UNREAD],
  next: string | null = null,
) => ({
  items,
  self: "/api/conversations?limit=20",
  first: "/api/conversations?limit=20",
  prev: null,
  next,
  last: next ?? "/api/conversations?limit=20",
})

export const MESSAGE_FROM_PEER = {
  id: "01930000-0000-7000-8000-000000030001",
  conversation_id: CONVERSATION_UNREAD.id,
  sender_id: PEER_USER_ID,
  receiver_id: SELF_USER_ID,
  body: "明天训练赛几点开始？",
  read_at: null,
  created_at: "2026-12-08T03:00:00Z",
}

export const MESSAGE_FROM_SELF = {
  id: "01930000-0000-7000-8000-000000030002",
  conversation_id: CONVERSATION_UNREAD.id,
  sender_id: SELF_USER_ID,
  receiver_id: PEER_USER_ID,
  body: "晚上八点，记得提前热身",
  read_at: null,
  created_at: "2026-12-08T03:05:00Z",
}

export const messagesPage = (
  items: Record<string, unknown>[] = [MESSAGE_FROM_PEER],
  next: string | null = null,
) => ({
  items,
  self: "/api/conversations/" + CONVERSATION_UNREAD.id + "/messages?limit=30",
  first: "/api/conversations/" + CONVERSATION_UNREAD.id + "/messages?limit=30",
  prev: null,
  next,
  last: next ?? "/api/conversations/" + CONVERSATION_UNREAD.id + "/messages?limit=30",
})

/* ---------------- 群发 ---------------- */

export const BROADCAST_UNREAD = {
  id: "01930000-0000-7000-8000-000000040001",
  title: "本周训练安排",
  body: "**周六下午两点** 在机房集合，带上笔记本。",
  author_id: SELF_USER_ID,
  author_name: "李老师",
  created_at: "2026-12-08T02:00:00Z",
  read_at: null,
}

export const BROADCAST_READ = {
  ...BROADCAST_UNREAD,
  id: "01930000-0000-7000-8000-000000040002",
  title: "机房维护通知",
  read_at: "2026-12-07T02:00:00Z",
}

export const broadcastsPage = (
  items: Record<string, unknown>[] = [BROADCAST_UNREAD, BROADCAST_READ],
  next: string | null = null,
) => ({
  items,
  self: "/api/broadcasts?scope=received&limit=20",
  first: "/api/broadcasts?scope=received&limit=20",
  prev: null,
  next,
  last: next ?? "/api/broadcasts?scope=received&limit=20",
})

/** 202 返回的群发记录（POST /api/broadcasts） */
export const BROADCAST_CREATED = {
  id: "01930000-0000-7000-8000-000000040009",
  author_id: SELF_USER_ID,
  author_name: "李老师",
  title: "周末集训通知",
  body: "周日 9:00 开始，地点待定。",
  created_at: "2026-12-08T04:00:00Z",
}
