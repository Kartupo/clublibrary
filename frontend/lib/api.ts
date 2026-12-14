// Shared API client for the web app. It follows the same conventions as the
// mobile client (mobile/src/api/client.ts): same base path, JSON bodies,
// Bearer token, and errors returned by the backend as {"error": "..."}.

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000/api";

// NEXT_PUBLIC_USE_MOCK=true makes lib/auth.ts answer with fake responses, so the
// screens can be tried without running the backend (same idea as the mobile app).
export const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK === "true";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

// Turns any error into a message the user can read (NFR-15): the server's own words, or
// ours when it sent none. Anything that is not an answer is a connection problem.
export function errorMessage(err: unknown) {
  if (err instanceof ApiError) return err.message || "The server could not complete the request. Try again.";
  return "Could not reach the server. Try again.";
}

// For an answer that came back fine but does not hold what the page needs
export function unexpectedAnswer(): never {
  throw new ApiError(502, "The server sent an unexpected answer. Try again.");
}

export async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; token?: string | null } = {},
): Promise<T> {
  const response = await fetch(`${BASE_URL}${path}`, {
    method: options.method ?? "GET",
    headers: {
      "Content-Type": "application/json",
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    cache: "no-store",
  });

  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const sent = (data as { error?: unknown } | null)?.error;
    throw new ApiError(response.status, typeof sent === "string" && sent ? sent : response.statusText);
  }
  return (data ?? {}) as T;
}

// "?q=robot&page=2" from the values that are set; empty ones are left out
export function queryString(params: Record<string, string | number | null | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, raw] of Object.entries(params)) {
    const value = typeof raw === "string" ? raw.trim() : raw;
    if (value !== null && value !== undefined && value !== "") query.set(key, String(value));
  }
  const text = query.toString();
  return text ? `?${text}` : "";
}

// Lists that load page by page (FR-73, FR-79)
export const PAGE_SIZE = 20;
export type PageMeta = { total: number; page: number; per_page: number; total_pages: number; has_next: boolean };

export const getHealth = () => request<{ status: string }>("/health");
