import { ApiError, request, setAccessToken, USE_MOCK } from "./client";
import { clearSession, loadSession, saveSession } from "./session";

export type User = {
  id: number;
  email: string;
  name: string;
  verified: boolean;
  // A Platform Administrator moderates from the web: the backend refuses their likes, comments,
  // answers and club requests (FR-40). Missing in sessions saved by older app versions.
  is_admin?: boolean;
};

export type LoginResponse = { access_token: string; user: User };

const UNIVERSITY_DOMAIN = "@itu.edu.tr";

// Assumed contract (to be agreed with the backend lead):
//   POST /auth/register            {email, password, name} -> 201 {message}
//   POST /auth/resend-verification {email}                 -> 200 {message}
//   POST /auth/login               {email, password}       -> 200 {access_token, user}
//                                  403 if the e-mail is not verified yet
//   POST /auth/logout              (Bearer token)          -> 200 {message}
//                                  ends every session of the user on the server
//   POST /auth/forgot-password     {email}                 -> 200 {message}
//   POST /auth/reset-password      {token, password}       -> 200 {message}
//                                  400 if the token is invalid or expired
//
// Mock mode: an e-mail starting with "unverified" gets a 403 on login,
// a wrong password is "wrong", and a reset token "expired" is rejected.
export function isUniversityEmail(email: string) {
  return email.trim().toLowerCase().endsWith(UNIVERSITY_DOMAIN);
}

export const PASSWORD_MIN_CHARS = 8; // FR-05
export const PASSWORD_MAX_BYTES = 72; // FR-05 (Turkish letters such as ğ count as 2 bytes)

// Returns a message that says which password rule is broken, or null if the password is fine.
// The same rules and words as the web (frontend/lib/auth.ts).
export function passwordProblem(password: string): string | null {
  if (password.length < PASSWORD_MIN_CHARS) {
    return `Password must be at least ${PASSWORD_MIN_CHARS} characters`;
  }
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) {
    return 'Password is too long. Use fewer characters (Turkish letters count double).';
  }
  return null;
}

const delay = (ms = 400) => new Promise((resolve) => setTimeout(resolve, ms));

export async function register(input: {
  email: string;
  password: string;
  name: string;
}): Promise<{ message: string }> {
  if (USE_MOCK) {
    await delay();
    if (!isUniversityEmail(input.email)) {
      throw new ApiError(400, `Use your ${UNIVERSITY_DOMAIN} address`);
    }
    return { message: "Verification e-mail sent" };
  }
  return request("/auth/register", { method: "POST", body: input });
}

export async function resendVerification(email: string) {
  if (USE_MOCK) {
    await delay();
    return { message: "Verification e-mail sent" };
  }
  return request<{ message: string }>("/auth/resend-verification", {
    method: "POST",
    body: { email },
  });
}

export async function login(input: {
  email: string;
  password: string;
}): Promise<LoginResponse> {
  let result: LoginResponse;
  if (USE_MOCK) {
    await delay();
    if (input.email.toLowerCase().startsWith("unverified")) {
      throw new ApiError(403, "Please verify your e-mail first");
    }
    if (input.password === "wrong") {
      throw new ApiError(401, "Invalid e-mail or password");
    }
    result = {
      access_token: "mock-token",
      user: { id: 1, email: input.email, name: "Mock User", verified: true, is_admin: false },
    };
  } else {
    result = await request("/auth/login", { method: "POST", body: input });
  }
  setAccessToken(result.access_token);
  await saveSession(result.access_token, result.user);
  return result;
}

export async function restoreSession(): Promise<User | null> {
  const session = await loadSession<User>();
  if (!session) return null;
  setAccessToken(session.token);
  return session.user;
}

const LOGOUT_TIMEOUT_MS = 5000;

export async function logout() {
  if (!USE_MOCK) {
    try {
      // FR-15: the old token stops working on the server too (request sends the current token)
      // A stalled connection must not keep the user logged in: stop waiting after 5 seconds
      await request<{ message: string }>("/auth/logout", { method: "POST", timeoutMs: LOGOUT_TIMEOUT_MS });
    } catch {
      // Even if the server cannot be reached, the user is logged out on this device
    }
  }
  setAccessToken(null);
  await clearSession();
}

export async function forgotPassword(email: string) {
  if (USE_MOCK) {
    await delay();
    return { message: "If this e-mail exists, a reset link was sent" };
  }
  return request<{ message: string }>("/auth/forgot-password", {
    method: "POST",
    body: { email },
  });
}

export async function resetPassword(input: { token: string; password: string }) {
  if (USE_MOCK) {
    await delay();
    if (input.token.trim().toLowerCase() === "expired") {
      throw new ApiError(400, "This reset link has expired. Request a new one.");
    }
    return { message: "Password updated" };
  }
  return request<{ message: string }>("/auth/reset-password", {
    method: "POST",
    body: input,
  });
}
