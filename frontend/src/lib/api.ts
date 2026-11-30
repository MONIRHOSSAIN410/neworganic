function getApiBase(): string {
  const envApi = process.env.NEXT_PUBLIC_API_URL;
  if (typeof window !== "undefined") {
    if (!envApi || envApi.includes("localhost")) {
      const hostname = window.location.hostname;
      if (hostname && hostname !== "localhost" && hostname !== "127.0.0.1") {
        return `http://${hostname}:5000/api`;
      }
    }
  }
  return envApi || "http://localhost:5000/api";
}

const inflightGets = new Map<string, Promise<unknown>>();
const responseCache = new Map<string, { data: unknown; expiresAt: number }>();
const GET_CACHE_TTL_MS = 15_000;

export function clearApiCache() {
  responseCache.clear();
}

export async function api<T>(
  path: string,
  options: RequestInit = {},
  token?: string,
): Promise<T> {
  const base = getApiBase();
  const url = `${base}${path}`;
  const method = (options.method || "GET").toUpperCase();
  const isCacheableGet = method === "GET" && !token && options.cache !== "no-store";

  if (!isCacheableGet && method !== "GET") {
    responseCache.clear();
  }

  if (isCacheableGet) {
    const cached = responseCache.get(url);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data as T;
    }
    const existing = inflightGets.get(url);
    if (existing) {
      return existing as Promise<T>;
    }
  }

  const headers: Record<string, string> = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers as Record<string, string> | undefined),
  };
  if (method !== "GET" && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const reqPromise = (async () => {
    const response = await fetch(url, {
      ...options,
      headers,
      cache: options.cache ?? (isCacheableGet ? "no-cache" : "no-store"),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || "Something went wrong");
    if (isCacheableGet) {
      responseCache.set(url, { data, expiresAt: Date.now() + GET_CACHE_TTL_MS });
    }
    return data as T;
  })();

  if (isCacheableGet) {
    inflightGets.set(url, reqPromise);
    try {
      return await reqPromise;
    } finally {
      inflightGets.delete(url);
    }
  }

  return reqPromise;
}
export const money = (amount: number) =>
  `৳ ${Number(amount || 0).toLocaleString("en-BD")}`;
