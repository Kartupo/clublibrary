import { describe, expect, it, vi } from "vitest";

import { actionsFor } from "@/components/club/club-members";
import { ApiError, errorMessage, queryString, request } from "@/lib/api";
import { dayKeyOf, eventTimes, formatDayHeading, formatEventSchedule, formatPostDate, shiftDay, shiftMonth, weekOf, weeksOfMonth } from "@/lib/dates";
import { searchKey } from "@/lib/display";
import { filtersFromUrl, filtersToUrl, hasActiveFilters, NO_FILTERS } from "@/lib/discover";
import { hasStarted } from "@/lib/events";
import { cameFrom, mayOpen, safeNextPath, startPage } from "@/lib/navigation";
import { videoPosterUrl } from "@/lib/posts";
import { clubVisibilityFrom } from "@/lib/profile";
import { fileProblem, uploadFile } from "@/lib/uploads";

import { answer, json } from "./helpers";

const MB = 1024 * 1024;

describe("dates (FR-56, style guide §2)", () => {
  const zone = { timeZone: "Europe/Istanbul" };

  it("shows UTC times in the viewer's time zone", () => {
    expect(formatEventSchedule("2026-12-15T15:00:00Z", null, zone)).toBe("Tue 15 Dec, 18:00");
    expect(formatEventSchedule("2026-12-15T15:00:00Z", null, { timeZone: "America/New_York" })).toBe("Tue 15 Dec, 10:00");
    expect(dayKeyOf("2026-12-15T22:30:00Z", "Europe/Istanbul")).toBe("2026-12-16");
  });

  it("shortens an end on the same day and spells out one on another day", () => {
    expect(formatEventSchedule("2026-12-15T15:00:00Z", "2026-12-15T17:00:00Z", zone)).toBe("Tue 15 Dec, 18:00–20:00");
    expect(formatEventSchedule("2026-12-15T15:00:00Z", "2026-12-15T22:00:00Z", zone)).toBe("Tue 15 Dec, 18:00 – Wed 16 Dec, 01:00");
    expect(eventTimes("2026-12-15T15:00:00Z", "2026-12-15T22:00:00Z", "Europe/Istanbul")).toEqual({ start: "18:00", end: null, until: "Wed 16 Dec, 01:00" });
  });

  it("writes midnight as 00:05 and a past event with its year", () => {
    expect(formatEventSchedule("2026-03-09T21:05:00Z", null, { ...zone, withYear: true })).toBe("Tue 10 Mar 2026, 00:05");
  });

  it("says how old a post is, then its date after a week", () => {
    const now = new Date("2026-12-13T12:00:00Z");
    const age = (iso: string) => formatPostDate(iso, now, "Europe/Istanbul");
    expect(age("2026-12-13T12:00:30Z")).toBe("Just now"); // a clock a little behind the server
    expect(age("2026-12-13T11:55:00Z")).toBe("5 min ago");
    expect(age("2026-12-13T10:00:00Z")).toBe("2h ago");
    expect(age("2026-12-10T10:00:00Z")).toBe("3d ago");
    expect(age("2026-11-12T10:00:00Z")).toBe("12 Nov");
    expect(age("2025-11-12T10:00:00Z")).toBe("12 Nov 2025");
  });

  it("answers null for a missing or broken time", () => {
    expect(formatEventSchedule("soon")).toBeNull();
    expect(formatPostDate(null)).toBeNull();
  });

  it("names a day with its year only in another year", () => {
    expect(formatDayHeading("2026-12-16", new Date("2026-12-13T12:00:00Z"))).toBe("Wed 16 Dec");
    expect(formatDayHeading("2027-01-05", new Date("2026-12-13T12:00:00Z"))).toBe("Tue 5 Jan 2027");
  });

  it("knows the weeks of a month, Monday first", () => {
    expect(weekOf("2026-12-20")).toEqual(["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"]);
    const december = weeksOfMonth("2026-12-14");
    expect([december.length, december[0][0], december[4][6]]).toEqual([5, "2026-11-30", "2027-01-03"]);
    expect(weeksOfMonth("2027-02-10")).toHaveLength(4); // it starts on a Monday and has 28 days
    expect([shiftDay("2026-12-31", 1), shiftDay("2026-03-01", -1), shiftMonth("2026-12-31", 2)]).toEqual(["2027-01-01", "2026-02-28", "2027-02-01"]);
  });

  it("closes answers at the start of an event (FR-57)", () => {
    const now = new Date("2026-12-15T15:00:00Z");
    expect(hasStarted({ starts_at: "2026-12-15T15:00:00Z" }, now)).toBe(true);
    expect(hasStarted({ starts_at: "2026-12-15T15:00:01Z" }, now)).toBe(false);
  });
});

describe("what a role may do to a member (T-08, FR-37, FR-38, FR-47)", () => {
  const member = { user_id: 2, role: "member" as const };
  const manager = { user_id: 3, role: "manager" as const };
  const captain = { user_id: 4, role: "captain" as const };

  it("lets the Captain do everything, except to themselves", () => {
    expect(actionsFor("captain", 4, member)).toEqual(["make-manager", "make-captain", "remove"]);
    expect(actionsFor("captain", 4, manager)).toEqual(["make-member", "make-captain", "remove"]);
    expect(actionsFor("captain", 4, captain)).toEqual([]);
  });

  it("lets a Manager only remove Members", () => {
    expect(actionsFor("manager", 3, member)).toEqual(["remove"]);
    expect(actionsFor("manager", 9, manager)).toEqual([]);
    expect(actionsFor("manager", 3, captain)).toEqual([]);
  });

  it("gives everyone else nothing", () => {
    for (const viewer of ["member", null] as const) expect(actionsFor(viewer, 9, member)).toEqual([]);
  });
});

describe("files (FR-21, FR-23, FR-24, FR-64)", () => {
  it("refuses a wrong type and a file that is too large", () => {
    expect(fileProblem("post_image", { type: "image/gif", size: 1 })).toContain("JPEG, PNG or WebP");
    expect(fileProblem("post_image", { type: "image/png", size: 10 * MB })).toBeNull();
    expect(fileProblem("post_image", { type: "image/png", size: 12 * MB })).toContain("12 MB");
    expect(fileProblem("post_video", { type: "video/quicktime", size: 50 * MB })).toBeNull();
    expect(fileProblem("post_video", { type: "video/mp4", size: 60 * MB })).toContain("50 MB");
    expect(fileProblem("club_proof", { type: "application/pdf", size: MB })).toBeNull();
    expect(fileProblem("club_proof", { type: "application/msword", size: MB })).toContain("PDF, JPEG or PNG");
  });

  it("sends a private proof with its type, and reports the progress", async () => {
    answer(json({ upload_url: "https://up.test", api_key: "k", timestamp: 1, signature: "s", folder: "f", upload_type: "authenticated", allowed_formats: ["pdf"] }));
    const sent: FormData[] = [];
    class FakeXhr {
      upload: { onprogress?: (event: object) => void } = {};
      onload?: () => void;
      status = 200;
      responseText = JSON.stringify({ secure_url: "https://files.test/a.pdf", public_id: "a", bytes: 5 });
      open() {}
      send(form: FormData) {
        sent.push(form);
        this.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 2 });
        this.onload?.();
      }
    }
    vi.stubGlobal("XMLHttpRequest", FakeXhr);
    const progress: number[] = [];
    const file = new File(["hello"], "proof.pdf", { type: "application/pdf" });
    const result = await uploadFile("token", "club_proof", file, (fraction) => progress.push(fraction));
    expect(result).toEqual({ url: "https://files.test/a.pdf", publicId: "a", format: null, bytes: 5 });
    expect(sent[0].get("type")).toBe("authenticated");
    expect(progress).toEqual([0.5, 1]);
  });

  it("finds the still of a video only on Cloudinary", () => {
    expect(videoPosterUrl("https://res.cloudinary.com/demo/video/upload/v1/a.mp4")).toBe("https://res.cloudinary.com/demo/video/upload/v1/a.jpg");
    expect(videoPosterUrl("https://example.com/a.mp4")).toBeNull();
  });
});

describe("Discover filters in the address (FR-77)", () => {
  it("survive a trip through the address", () => {
    const filters = { tab: "events", query: "robot & ışık", kind: null, category: "science", eventType: "workshop" } as const;
    expect(filtersFromUrl(new URLSearchParams(filtersToUrl(filters)))).toEqual(filters);
    expect(filtersToUrl(NO_FILTERS)).toBe("");
  });

  it("ignore values the server would refuse", () => {
    expect(filtersFromUrl(new URLSearchParams("tab=people&category=cooking&kind=band&type=party"))).toEqual(NO_FILTERS);
  });

  it("count only what narrows the shown tab", () => {
    expect(hasActiveFilters({ ...NO_FILTERS, query: "  " })).toBe(false);
    expect(hasActiveFilters({ ...NO_FILTERS, eventType: "social" })).toBe(false);
    expect(hasActiveFilters({ ...NO_FILTERS, tab: "posts", query: "robot" })).toBe(false);
    expect(hasActiveFilters({ ...NO_FILTERS, tab: "posts", category: "arts" })).toBe(true);
  });
});

describe("after log in", () => {
  const origin = "https://clublibrary.test";

  it("starts on the feed, and an administrator, who has none, with the club requests (FR-13, FR-40)", () => {
    expect([startPage({ is_admin: false }), startPage({ is_admin: true })]).toEqual(["/home", "/admin/requests"]);
  });

  it("keeps students out of /admin, and administrators out of what only students have (FR-32, FR-39)", () => {
    const student = { is_admin: false }, admin = { is_admin: true };
    for (const path of ["/admin/requests", "/admin"]) expect([mayOpen(student, path), mayOpen(admin, path)]).toEqual([false, true]);
    for (const path of ["/home", "/profile", "/clubs", "/clubs/requests", "/clubs/requests/new"]) expect([mayOpen(student, path), mayOpen(admin, path)]).toEqual([true, false]);
    for (const path of ["/clubs/3", "/posts/7", "/users/2"]) expect([mayOpen(student, path), mayOpen(admin, path)]).toEqual([true, true]);
  });

  it("goes back only to the page that is before this one", () => {
    const list = ["https://clublibrary.test/clubs/3?tab=x", "https://clublibrary.test/clubs/3/events/new"].map((url) => ({ url }));
    vi.stubGlobal("navigation", { canGoBack: true, currentEntry: { index: 1 }, entries: () => list });
    expect([cameFrom("/clubs/3"), cameFrom("/clubs")]).toEqual([true, false]);
    vi.stubGlobal("navigation", undefined); // an older browser
    expect(cameFrom("/clubs/3")).toBe(false);
  });

  it("returns to the page that asked for it", () => {
    expect(safeNextPath("/clubs/3?tab=events#top", origin, "/home")).toBe("/clubs/3?tab=events#top");
  });

  it("never leaves the site", () => {
    for (const next of ["//evil.test", "/\\evil.test", "/\t/evil.test", "https://evil.test", "/.//evil.test", "/x/..//evil.test", "/%2e//evil.test", "javascript:alert(1)", "", null]) {
      expect(safeNextPath(next, origin, "/home")).toBe("/home");
    }
  });
});

describe("requests (NFR-15)", () => {
  it("use the server's words, or ours when it sent none", async () => {
    answer(json({ error: "Post not found." }, 404), new Response("<html>", { status: 500 }));
    const first = await request("/posts/1").catch((err: unknown) => err);
    expect(first).toBeInstanceOf(ApiError);
    expect([(first as ApiError).status, errorMessage(first)]).toEqual([404, "Post not found."]);
    expect(errorMessage(await request("/posts/1").catch((err) => err))).toBe("The server could not complete the request. Try again.");
    expect(errorMessage(new TypeError("Failed to fetch"))).toBe("Could not reach the server. Try again.");
  });

  it("leave empty values out of the address", () => {
    expect(queryString({ q: " robot ", category: null, kind: "", page: 2 })).toBe("?q=robot&page=2");
  });
});

it("finds names written with or without Turkish letters", () => {
  expect(["Güneş", "IŞIK", "İTÜ Çınar"].map(searchKey)).toEqual(["gunes", "isik", "itu cinar"]);
});

it("never shows roles while the clubs are hidden (T-05)", () => {
  expect(clubVisibilityFrom(false, true)).toBe("hidden");
  expect(clubVisibilityFrom(true, false)).toBe("clubs_only");
  expect(clubVisibilityFrom(true, true)).toBe("clubs_and_roles");
});
