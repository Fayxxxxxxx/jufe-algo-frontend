/** features/contest 公共出口 */
export { default as ContestTable } from "./components/ContestTable.vue"
export { default as ContestMatrixTable } from "./components/ContestMatrixTable.vue"
export { default as ContestCalendarTable } from "./components/ContestCalendarTable.vue"
export { useContests } from "./useContests"
export { useContestCalendar, defaultCalendarRange } from "./useContestCalendar"
export {
  fetchContests,
  fetchContestMatrix,
  fetchContestCalendar,
  type Contest,
  type ContestsPage,
  type ContestPhase,
  type ContestMatrix,
  type ContestMatrixRow,
  type CalendarEntry,
  type ContestCalendarPage,
  type ContestsQuery,
  type CalendarQuery,
  type ApiResult,
} from "./api"
export {
  contestPhaseText,
  contestPhaseTone,
  contestDurationText,
  CONTEST_PHASES,
  OFFICIAL_RANK_UNAVAILABLE_NOTE,
} from "./constants"
