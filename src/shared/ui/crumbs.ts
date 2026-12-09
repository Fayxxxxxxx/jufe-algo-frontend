/** 面包屑条目：`label` 必填；末级（当前页）不带 `to`，其余可点。 */
export interface Crumb {
  label: string
  to?: string
}
