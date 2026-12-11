import { describe, expect, it } from "vitest"
import { userTeamRoleLabel } from "../../format"

describe("资料页团队角色文案", () => {
  it("LEADER→组长、MEMBER/未知→成员", () => {
    expect(userTeamRoleLabel("LEADER")).toBe("组长")
    expect(userTeamRoleLabel("MEMBER")).toBe("成员")
    expect(userTeamRoleLabel("OTHER")).toBe("成员")
    expect(userTeamRoleLabel(undefined)).toBe("成员")
  })
})
