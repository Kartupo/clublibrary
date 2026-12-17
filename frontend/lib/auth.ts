// Account calls for the web app: sign-up and e-mail verification (WBS-3.2),
// login, logout and password reset (WBS-4.2).
// Endpoints of the Flask auth API (backend/api/routes/auth.py, WBS-3.1, WBS-4.1):
//   POST /auth/register            {name, email, password} -> 201 {message}
//                                  409 if a verified account already uses the e-mail
//   POST /auth/resend-verification {email}                 -> 200 {message}
//   POST /auth/verify-email        {token}                 -> 200 {message}
//                                  400 if the link is invalid or expired
//   POST /auth/login               {email, password}       -> 200 {access_token, user}
//                                  401 wrong e-mail or password, 403 not verified yet
//   POST /auth/logout              (Bearer token)          -> 200 {message}
//   POST /auth/forgot-password     {email}                 -> 200 {message} (same for unknown e-mails)
//   POST /auth/reset-password      {token, password}       -> 200 {message}
//                                  400 if the link or code is invalid or expired
// Errors come back as {"error": "..."} and become an ApiError (lib/api.ts).
//
// Mock mode (NEXT_PUBLIC_USE_MOCK=true), for trying the screens without the backend:
//   - an e-mail starting with "taken" is treated as an already verified account
//   - the verification or reset token "expired" is rejected as expired
//   - login: an e-mail starting with "new" is not verified yet; the password "wrong" fails

import { ApiError, request, USE_MOCK } from "./api";

export const UNIVERSITY_DOMAIN = "@itu.edu.tr";
export const PASSWORD_MIN_CHARS = 8; // FR-05
export const PASSWORD_MAX_BYTES = 72; // FR-05 (Turkish letters such as ğ count as 2 bytes)
export const RESEND_COOLDOWN_SECONDS = 30; // FR-11

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase(); // FR-03: e-mails are compared without letter case
}

export function isUniversityEmail(email: string) {
  return normalizeEmail(email).endsWith(UNIVERSITY_DOMAIN); // FR-02
}

// Returns a message that says which password rule is broken, or null if the password is fine.
export function passwordProblem(password: string): string | null {
  if (password.length < PASSWORD_MIN_CHARS) {
    return `Password must be at least ${PASSWORD_MIN_CHARS} characters`;
  }
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) {
    return "Password is too long. Use fewer characters (Turkish letters count double).";
  }
  return null;
}

const delay = (ms = 400) => new Promise((resolve) => setTimeout(resolve, ms));

type Message = { message: string };

export async function register(input: {
  name: string;
  email: string;
  password: string;
}): Promise<Message> {
  if (USE_MOCK) {
    await delay();
    if (!isUniversityEmail(input.email)) {
      throw new ApiError(400, `Use your ${UNIVERSITY_DOMAIN} address`);
    }
    if (input.email.startsWith("taken")) {
      throw new ApiError(409, "An account with this e-mail address already exists.");
    }
    return { message: "Verification e-mail sent. Please check your inbox." };
  }
  return request<Message>("/auth/register", { method: "POST", body: input });
}

export async function resendVerification(email: string): Promise<Message> {
  if (USE_MOCK) {
    await delay();
    return { message: "Verification e-mail sent. Please check your inbox." };
  }
  return request<Message>("/auth/resend-verification", {
    method: "POST",
    body: { email },
  });
}

export async function verifyEmail(token: string): Promise<Message> {
  if (USE_MOCK) {
    await delay();
    if (token.trim().toLowerCase() === "expired") {
      throw new ApiError(400, "This verification link has expired. Please request a new one.");
    }
    return { message: "Your e-mail address has been verified. You can now log in to Clublibrary." };
  }
  return request<Message>("/auth/verify-email", {
    method: "POST",
    body: { token },
  });
}

export type User = {
  id: number;
  email: string;
  name: string;
  verified: boolean;
  is_admin: boolean;
  department: string | null;
  study_year: number | null;
  interests: string | null;
  photo_url: string | null;
  // Who can see the user's clubs on their profile (T-05); only ever sent to the user themselves
  club_visibility: ClubVisibility;
  created_at: string | null;
};

export type ClubVisibility = "clubs_and_roles" | "clubs_only" | "hidden";

export type LoginResult = { access_token: string; user: User };

export async function login(input: { email: string; password: string }): Promise<LoginResult> {
  if (USE_MOCK) {
    await delay();
    if (input.password === "wrong") {
      throw new ApiError(401, "Invalid e-mail or password.");
    }
    if (input.email.startsWith("new")) {
      throw new ApiError(403, "Please verify your e-mail address before logging in.");
    }
    const user: User = {
      id: 1,
      email: input.email,
      name: "Test Student",
      verified: true,
      is_admin: false,
      department: null,
      study_year: null,
      interests: null,
      photo_url: null,
      club_visibility: "clubs_and_roles",
      created_at: null,
    };
    return { access_token: "mock-token", user };
  }
  return request<LoginResult>("/auth/login", { method: "POST", body: input });
}

export async function logout(token: string): Promise<Message> {
  if (USE_MOCK) {
    await delay();
    return { message: "Logged out successfully." };
  }
  return request<Message>("/auth/logout", { method: "POST", token });
}

export async function forgotPassword(email: string): Promise<Message> {
  if (USE_MOCK) {
    await delay();
    return { message: "If an account exists for this e-mail, a password reset link has been sent." };
  }
  return request<Message>("/auth/forgot-password", { method: "POST", body: { email } });
}

export async function resetPassword(input: { token: string; password: string }): Promise<Message> {
  if (USE_MOCK) {
    await delay();
    if (input.token.trim().toLowerCase() === "expired") {
      throw new ApiError(
        400,
        "This password reset link is invalid or has expired. Please request a new one.",
      );
    }
    return { message: "Password updated successfully. You can now log in." };
  }
  return request<Message>("/auth/reset-password", { method: "POST", body: input });
}

// Turns any error into a message the user can read (NFR-15).
export function errorMessage(err: unknown) {
  return err instanceof ApiError ? err.message : "Could not reach the server. Try again.";
}
