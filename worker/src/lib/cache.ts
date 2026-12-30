/**
 * Lightweight SHA-256 hashing & Edge Cache API helpers.
 * Safe in Cloudflare Workers and degrades gracefully in Node/Vitest tests where `caches` may be absent.
 */

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function getEdgeCache(): Cache | null {
  try {
    if (typeof caches !== "undefined" && "default" in caches) {
      return (caches as unknown as { default: Cache }).default;
    }
  } catch {
    return null;
  }
  return null;
}

export async function getCachedJson<T>(cacheKeyUrl: string): Promise<T | null> {
  const cache = getEdgeCache();
  if (!cache) return null;
  try {
    const match = await cache.match(new Request(cacheKeyUrl, { method: "GET" }));
    if (!match) return null;
    return (await match.json()) as T;
  } catch {
    return null;
  }
}

export async function putCachedJson(
  cacheKeyUrl: string,
  data: unknown,
  ttlSeconds: number
): Promise<void> {
  const cache = getEdgeCache();
  if (!cache) return;
  try {
    const response = new Response(JSON.stringify(data), {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": `public, max-age=${ttlSeconds}`,
      },
    });
    await cache.put(new Request(cacheKeyUrl, { method: "GET" }), response);
  } catch {
    // Non-fatal: cache write failure must never break API responses.
  }
}

