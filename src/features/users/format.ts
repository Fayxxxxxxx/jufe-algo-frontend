/**
 * 资料页团队卡的展示口径。
 *
 * 不 import features/team（避免 users → team 横向依赖）；shared/utils/team.ts 的
 * teamMyStatusLabel 只认小写 leader/member，不能直接用于契约里的 LEADER/MEMBER。
 */
export const userTeamRoleLabel = (role: unknown): string => (role === "LEADER" ? "组长" : "成员")
