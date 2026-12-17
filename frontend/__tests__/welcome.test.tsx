import { act, fireEvent, render, screen } from "@testing-library/react";
import { Activity, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ForgotForm } from "@/app/forgot-password/forgot-form";
import { LoginForm } from "@/app/login/login-form";
import { SignUpForm } from "@/app/signup/signup-form";
import { CheckEmail } from "@/app/verify-email/check-email";
import { clearSession, endSession, loadSession } from "@/lib/session";

import { answer, json } from "./helpers";

const { router } = vi.hoisted(() => ({ router: { push: vi.fn(), replace: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const submit = () => act(async () => void fireEvent.submit(document.querySelector("form")!));

// Next.js keeps the pages that were left in memory, hidden, inside <Activity>
function pages(page: ReactNode) {
  const at = (mode: "visible" | "hidden") => <Activity mode={mode}>{page}</Activity>;
  const { rerender } = render(at("visible"));
  return { leaveAndComeBack: () => [at("hidden"), at("visible")].forEach((next) => rerender(next)) };
}

beforeEach(() => {
  vi.clearAllMocks();
  clearSession();
});

describe("the pages before log in, opened a second time", () => {
  it("sign up is ready again, with the address to correct and without the password (FR-01)", async () => {
    answer(json({ message: "ok" }, 201));
    const { leaveAndComeBack } = pages(<SignUpForm />);
    type("Full name", "Deniz Arslan");
    type("University e-mail", "denis@itu.edu.tr");
    type("Password", "secret123");
    type("Confirm password", "secret123");
    await submit();
    expect(router.push).toHaveBeenCalledWith("/verify-email?email=denis%40itu.edu.tr");
    leaveAndComeBack();
    expect(screen.getByRole("button", { name: "Sign up" }).hasAttribute("disabled")).toBe(false);
    expect([screen.getByLabelText("University e-mail"), screen.getByLabelText("Password")].map((field) => (field as HTMLInputElement).value)).toEqual(["denis@itu.edu.tr", ""]);
  });

  it("another reset e-mail can be asked for (FR-16)", async () => {
    answer(json({ message: "If the address has an account, we sent a link." }));
    const { leaveAndComeBack } = pages(<ForgotForm />);
    type("University e-mail", "denis@itu.edu.tr");
    await submit();
    expect(await screen.findByText("If the address has an account, we sent a link.")).toBeDefined();
    leaveAndComeBack();
    expect(screen.getByRole("button", { name: "Send reset link" })).toBeDefined();
  });
});

it("an account that is not verified can ask for the e-mail at once, and reads no untrue words (FR-12)", async () => {
  const fetch = answer(json({ message: "Verification e-mail sent." }));
  render(<CheckEmail email="deniz@itu.edu.tr" sent={false} />);
  expect(screen.queryByText(/We sent a verification link/)).toBeNull();
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Send verification e-mail" })));
  expect(await screen.findByText("Verification e-mail sent.")).toBeDefined();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: "Send verification e-mail (30s)" })).toBeDefined();
});

describe("log in", () => {
  it("says why when the server ended the session, and nothing after a log out (NFR-15)", async () => {
    endSession();
    const { unmount } = render(<LoginForm />);
    expect(screen.getByRole("alert").textContent).toBe("Your session has ended. Please log in again.");
    unmount();
    clearSession();
    render(<LoginForm />);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("starts the session, and leads an unverified account to its own page", async () => {
    answer(json({ error: "Verify your e-mail first." }, 403), json({ access_token: "t", user: { id: 1, name: "Deniz", is_admin: false } }));
    render(<LoginForm />);
    type("University e-mail", "Deniz@itu.edu.tr ");
    type(/^Password/, "secret123");
    await submit();
    expect(screen.getByRole("link", { name: "Resend verification e-mail" }).getAttribute("href")).toBe("/verify-email?sent=0&email=deniz%40itu.edu.tr");
    await submit();
    expect(router.replace).toHaveBeenCalledWith("/home");
    expect(loadSession()?.token).toBe("t");
  });
});
