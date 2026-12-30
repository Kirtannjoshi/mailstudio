import { getCachedJson, putCachedJson, sha256Hex } from "./cache";
import type { AuthUser, WorkerEnv } from "./types";

const AUTH_CACHE_TTL_SECONDS = 60;

export interface VerifyAuthResult {
  user: AuthUser | null;
  error?: string;
  status?: number;
}

/**
 * Verifies a Supabase Bearer JWT by checking `/auth/v1/user` and caching
 * only the non-sensitive `{ id, email }` result under the SHA-256 hash of the token
 * for 60 seconds. This eliminates repeated Supabase Auth round-trips during bursts.
 */
export async function verifySupabaseToken(
  authorizationHeader: string | undefined,
  env: WorkerEnv
): Promise<VerifyAuthResult> {
  if (!authorizationHeader || !authorizationHeader.startsWith("Bearer ")) {
    return { user: null, error: "Missing or invalid Authorization header.", status: 401 };
  }

  const token = authorizationHeader.slice("Bearer ".length).trim();
  if (!token) {
    return { user: null, error: "Empty bearer token.", status: 401 };
  }

  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
    return {
      user: null,
      error: "Supabase authentication is not configured on this Worker.",
      status: 503,
    };
  }

  const tokenHash = await sha256Hex(token);
  const cacheKey = `https://cache.mailstudio.internal/auth/${tokenHash}`;
  const cachedUser = await getCachedJson<AuthUser>(cacheKey);
  if (cachedUser) {
    return { user: cachedUser };
  }

  const supabaseBase = env.SUPABASE_URL.replace(/\/+$/, "");
  const response = await fetch(`${supabaseBase}/auth/v1/user`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: env.SUPABASE_ANON_KEY,
    },
  });

  if (!response.ok) {
    return { user: null, error: "Invalid or expired session token.", status: 401 };
  }

  const payload = (await response.json()) as { id?: string; email?: string };
  if (!payload.id || !payload.email) {
    return { user: null, error: "Malformed user profile returned by auth provider.", status: 401 };
  }

  const user: AuthUser = { id: payload.id, email: payload.email };
  await putCachedJson(cacheKey, user, AUTH_CACHE_TTL_SECONDS);
  return { user };
}

