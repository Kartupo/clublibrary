// Without EXPO_PUBLIC_API_URL the app uses the deployed API (see mobile/.env.example)
const BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? "https://clublibrary-api.vercel.app/api";

export const USE_MOCK = process.env.EXPO_PUBLIC_USE_MOCK === "true";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

// The words to show for a failed request: the server's message, or the fallback when the
// server sent none; anything that is not an answer from the server is a connection problem.
export function errorMessage(
  err: unknown,
  fallback = "The server could not complete the request. Try again.",
): string {
  if (err instanceof ApiError) return err.message || fallback;
  return "Could not reach the server. Try again.";
}

let accessToken: string | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export async function request<T>(
  path: string,
  // timeoutMs: give up (the request rejects) when the server has not answered in this time
  options: { method?: string; body?: unknown; timeoutMs?: number } = {},
): Promise<T> {
  const controller = options.timeoutMs ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), options.timeoutMs) : null;
  try {
    const response = await fetch(`${BASE_URL}${path}`, {
      method: options.method ?? "GET",
      headers: {
        "Content-Type": "application/json",
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
      ...(controller ? { signal: controller.signal } : {}),
    });

    const data: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const sent = (data as { error?: unknown } | null)?.error;
      // The message can be empty (no JSON message, and HTTP/2 has no status text): screens
      // show it through errorMessage() below, which always has words (NFR-15)
      throw new ApiError(response.status, typeof sent === "string" && sent ? sent : response.statusText);
    }
    return (data ?? {}) as T;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export const getHealth = () => request<{ status: string }>("/health");
