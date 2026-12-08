import { describe, expect, it } from "vitest"
import {
  PKCE_CHALLENGE_PATTERN,
  createCodeChallenge,
  createCodeVerifier,
  createPkcePair,
} from "../pkce"

describe("PKCE（S256）", () => {
  it("verifier/challenge 都是 43 字符 base64url（契约 pattern）", async () => {
    const pair = await createPkcePair()
    expect(pair.verifier).toHaveLength(43)
    expect(pair.challenge).toHaveLength(43)
    expect(PKCE_CHALLENGE_PATTERN.test(pair.challenge)).toBe(true)
    expect(pair.verifier).not.toBe(pair.challenge)
  })

  it("每次生成都不同（随机性）", async () => {
    const a = await createPkcePair()
    const b = await createPkcePair()
    expect(a.verifier).not.toBe(b.verifier)
    expect(a.challenge).not.toBe(b.challenge)
  })

  it("同一 verifier 的 challenge 稳定（S256 是确定性的）", async () => {
    const verifier = createCodeVerifier()
    const first = await createCodeChallenge(verifier)
    const second = await createCodeChallenge(verifier)
    expect(first).toBe(second)
    expect(PKCE_CHALLENGE_PATTERN.test(first)).toBe(true)
  })
})
