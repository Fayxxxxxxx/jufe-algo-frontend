/**
 * PKCE（S256）工具 —— 授权页作为「发起方」生成 challenge 与 verifier。
 *
 * 契约（private.yaml PluginAuthorizationCreateRequest）：
 *   「PKCE S256 challenge 由发起方（授权页）生成并提交；verifier 由授权页自行保存，
 *     在 POST /api/plugin/tokens 交换时用 verifier 校验」。
 *
 * 所以：
 * - 创建授权时只发 **code_challenge**（43 字符 base64url）；
 * - verifier 只在授权页内存里活一次，通过 postMessage 交给打开本页的插件（opener），
 *   **不落 localStorage / 不写日志 / 不进 URL**。
 */

/** base64url（无 padding），与 RFC 7636 一致 */
const base64Url = (bytes: Uint8Array): string => {
  let binary = ""
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte)
  })
  // 浏览器与 Node 18+ 都有 btoa（happy-dom 环境同样可用）
  const base64 = btoa(binary)
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "")
}

/** 随机 code_verifier（43 个 base64url 字符 ≈ 32 字节熵，符合 RFC 7636 的 43..128 长度） */
export const createCodeVerifier = (): string => {
  const bytes = new Uint8Array(32)
  const cryptoApi = globalThis.crypto
  if (!cryptoApi?.getRandomValues) {
    // 理论上不会走到：浏览器与 Node18+ 都有 WebCrypto。
    throw new Error("当前环境缺少 crypto.getRandomValues，无法生成 PKCE verifier")
  }
  cryptoApi.getRandomValues(bytes)
  return base64Url(bytes)
}

/** S256 challenge = base64url(SHA-256(verifier))，长度固定 43 */
export const createCodeChallenge = async (verifier: string): Promise<string> => {
  const cryptoApi = globalThis.crypto
  if (!cryptoApi?.subtle) {
    throw new Error("当前环境缺少 crypto.subtle，无法计算 PKCE challenge")
  }
  const data = new TextEncoder().encode(verifier)
  const digest = await cryptoApi.subtle.digest("SHA-256", data)
  return base64Url(new Uint8Array(digest))
}

export interface PkcePair {
  verifier: string
  challenge: string
}

/** 一次性生成一对（verifier 只在调用方内存里保留） */
export const createPkcePair = async (): Promise<PkcePair> => {
  const verifier = createCodeVerifier()
  const challenge = await createCodeChallenge(verifier)
  return { verifier, challenge }
}

/** 契约要求：challenge 必须是 43 字符 base64url */
export const PKCE_CHALLENGE_PATTERN = /^[A-Za-z0-9_-]{43}$/
