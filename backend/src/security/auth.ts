/**
 * Constant-time Web Crypto secret comparison & account identity resolution.
 * Never trust an unverified client-supplied accountId.
 */

export async function timingSafeEqualSecret(
  provided: string,
  expected: string
): Promise<boolean> {
  const enc = new TextEncoder();
  const a = await crypto.subtle.digest("SHA-256", enc.encode(provided));
  const b = await crypto.subtle.digest("SHA-256", enc.encode(expected));
  const viewA = new Uint8Array(a);
  const viewB = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < viewA.length; i++) {
    diff |= viewA[i] ^ viewB[i];
  }
  return diff === 0;
}

export interface AuthResolution {
  authenticated: boolean;
  accountId: string;
  reason?: string;
}

export async function resolveAuthenticatedAccount(
  request: Request,
  configuredApiToken?: string
): Promise<AuthResolution> {
  const url = new URL(request.url);
  const isLocalDevHost =
    url.hostname === "localhost" || url.hostname === "127.0.0.1";

  const expected = configuredApiToken?.trim();
  if (!expected) {
    if (isLocalDevHost) {
      return { authenticated: true, accountId: "belo-primary" };
    }
    return {
      authenticated: false,
      accountId: "",
      reason: "Falta configurar CARDOPS_API_TOKEN en el Worker.",
    };
  }

  const authHeader = request.headers.get("Authorization") ?? "";
  const token = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : authHeader.trim();

  if (!token) {
    return {
      authenticated: false,
      accountId: "",
      reason: "Credencial de sesión requerida.",
    };
  }

  const valid = await timingSafeEqualSecret(token, expected);
  if (!valid) {
    return {
      authenticated: false,
      accountId: "",
      reason: "Token de sesión inválido.",
    };
  }

  // Single-account hackathon mapping derived strictly server-side
  return { authenticated: true, accountId: "belo-primary" };
}
