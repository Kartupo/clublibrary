import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ClubPage } from "@/components/club/club-page";
import { ClubTile } from "@/components/club/club-tile";
import { EventRow } from "@/components/event/event-row";
import { EditProfileForm } from "@/components/profile/edit-profile-form";
import { PostCard } from "@/components/post/post-card";
import type { User } from "@/lib/auth";
import type { ClubDetail } from "@/lib/clubs";
import type { DiscoverClub } from "@/lib/discover";
import { saveSession } from "@/lib/session";

import { answer, club, json, makePost, noPosts, onComputer } from "./helpers";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/clubs/3" }));

const me: User = {
  id: 9, email: "a@itu.edu.tr", name: "Deniz Arslan", verified: true, is_admin: false, department: null, study_year: null,
  interests: null, photo_url: null, club_visibility: "clubs_and_roles", created_at: null,
};

const button = (name: string | RegExp) => screen.queryByRole("button", { name });

describe("a post in a feed (FR-67)", () => {
  it("links to the club and the post, and says what is in it", () => {
    render(<PostCard post={makePost()} />);
    expect(screen.getByRole("link", { name: /Robotics Club/ }).getAttribute("href")).toBe("/clubs/3");
    expect(screen.getByRole("link", { name: "Our workshop is this Wednesday." }).getAttribute("href")).toBe("/posts/7");
    expect(screen.getByRole("link", { name: "1 comment, open the post" })).toBeDefined();
    expect(button("Like the post by Robotics Club, 24 likes")?.getAttribute("aria-pressed")).toBe("false");
  });

  it("shows an administrator only the count (FR-40)", () => {
    render(<PostCard post={makePost()} canLike={false} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("24")).toBeDefined();
  });
});

describe("a club in Discover", () => {
  const found: DiscoverClub = { ...club, description: "We build robots.", contact_info: null, member_count: 1, follower_count: 0, my_role: "student", is_following: false };

  it("can be followed by a student, and says why it failed", async () => {
    answer(json({ error: "Club not found." }, 404), json({ is_following: true }, 201));
    const onFollowed = vi.fn();
    render(<ClubTile club={found} token="t" onFollowed={onFollowed} />);
    expect(screen.getByText("1 member")).toBeDefined();
    fireEvent.click(button("Follow Robotics Club")!);
    expect((await screen.findByRole("alert")).textContent).toBe("Club not found.");
    fireEvent.click(button("Follow Robotics Club")!);
    await waitFor(() => expect(onFollowed).toHaveBeenCalledWith(3, true));
  });

  it("shows a member their role and an administrator no button", () => {
    const { rerender } = render(<ClubTile club={{ ...found, my_role: "manager" }} token="t" onFollowed={vi.fn()} />);
    expect(screen.getByText("Manager")).toBeDefined();
    rerender(<ClubTile club={{ ...found, my_role: "admin" }} token="t" onFollowed={vi.fn()} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});

it("an event says when, where, and whether the viewer goes (FR-61)", () => {
  render(
    <EventRow
      event={{ id: 5, title: "Monthly planning", event_type: "meeting", starts_at: "2026-12-18T16:00:00Z", location: "Student centre", visibility: "members" }}
      clubName="Robotics Club"
      going
    />,
  );
  const row = screen.getByRole("link");
  expect(row.getAttribute("href")).toBe("/events/5");
  for (const text of ["Robotics Club · Meeting", "Fri 18 Dec, 19:00 · Student centre", "Members only", "Going"]) expect(within(row).getByText(text)).toBeDefined();
});

describe("the club page for each role (T-08, FR-40)", () => {
  const people = [
    { user_id: 1, name: "Deniz Arslan", role: "captain" as const },
    { user_id: 2, name: "Ece Yalçın", role: "member" as const },
  ].map((person) => ({ ...person, photo_url: null, department: null, study_year: null, joined_at: null }));
  const detail: ClubDetail = {
    ...club, description: null, contact_info: null, created_at: null, member_count: 4, hidden_member_count: 2, my_role: "student",
    is_following: false, has_pending_membership_request: false, members: people, past_events: [],
    upcoming_events: [{ id: 5, title: "Monthly planning", event_type: "meeting", starts_at: "2026-12-18T16:00:00Z", visibility: "members", is_teaser: true }],
  };

  beforeEach(() => saveSession({ token: "t", user: me }));

  async function open(changes: Partial<ClubDetail>, requests?: unknown[]) {
    if (changes.my_role === "admin") saveSession({ token: "t", user: { ...me, is_admin: true } });
    answer(json({ club: { ...detail, ...changes } }), ...(requests ? [json({ requests })] : []), noPosts());
    render(<ClubPage id={3} />);
    await screen.findByRole("heading", { level: 1, name: "Robotics Club" });
  }

  const waiting = [{ id: 1, user_id: 20, created_at: null, user: { id: 20, name: "Ada Güneş", department: null, study_year: null, photo_url: null } }];
  const tabs = () => screen.getAllByRole("tab").map((tab) => tab.textContent);

  it("a student can join and follow, and manages nothing", async () => {
    onComputer();
    await open({});
    expect(tabs()).toEqual(["Posts", "Events1"]);
    expect(button("Request to join")).not.toBeNull();
    expect(button("Follow Robotics Club")).not.toBeNull();
    expect(button("Club options")).toBeNull();
    expect(button(/^Manage /)).toBeNull();
    expect(screen.queryByText(/Join requests/)).toBeNull();
    expect(screen.getByText("2 members keep their clubs private.")).toBeDefined();
    expect(await screen.findByText("This club has not posted anything yet.")).toBeDefined();
    fireEvent.click(screen.getByRole("tab", { name: /Events/ }));
    expect(await screen.findByText("Join the club to see details.")).toBeDefined();
  });

  it("on phones the members are a tab, which says how many requests wait", async () => {
    await open({ my_role: "manager", description: "We build robots." }, waiting);
    expect(tabs()).toEqual(["Posts", "Events1", "Members41 waiting"]);
    expect(screen.getByText("We build robots.")).toBeDefined();
    expect(button("Approve Ada Güneş")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: /Members/ }));
    expect(await screen.findByRole("button", { name: "Approve Ada Güneş" })).toBeDefined();
    expect(screen.getByRole("link", { name: "Ece Yalçın" })).toBeDefined();
  });

  it("an administrator only looks", async () => {
    await open({ my_role: "admin" });
    expect(button("Request to join")).toBeNull();
    expect(button("Follow Robotics Club")).toBeNull();
    expect(button("Club options")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: /Events/ }));
    expect(await screen.findByText("Only members see the details.")).toBeDefined();
  });

  it("an administrator can make a member the Captain (FR-30, FR-31)", async () => {
    onComputer();
    await open({ my_role: "admin" });
    fireEvent.click(button("Change Captain")!);
    const choice = screen.getByRole("combobox", { name: "New Captain" });
    expect(screen.getByText("Choose a member first")).toBeDefined();
    expect(document.activeElement).toBe(choice);
    expect(within(choice).getAllByRole("option").map((option) => option.textContent)).toEqual(["Choose a member", "Ece Yalçın"]);
    const swapped = people.map((person) => ({ ...person, role: person.user_id === 2 ? ("captain" as const) : ("member" as const) }));
    const fetch = answer(json({}), json({ club: { ...detail, my_role: "admin", members: swapped } }));
    fireEvent.change(choice, { target: { value: "2" } });
    expect(screen.getByText("Only current members. Deniz Arslan becomes a Member.")).toBeDefined();
    fireEvent.click(button("Change Captain")!);
    expect(await screen.findAllByText("Ece Yalçın is the new Captain of Robotics Club.")).not.toHaveLength(0);
    expect([String(fetch.mock.calls[0][0]), String(fetch.mock.calls[0][1]?.body)]).toEqual(["http://api.test/api/admin/clubs/3/captain", '{"new_captain_id":2}']);
    expect(screen.getByText("Only current members. Ece Yalçın becomes a Member.")).toBeDefined();
  });

  it("a member can leave, but not edit", async () => {
    await open({ my_role: "member" });
    fireEvent.click(button("Club options")!);
    expect((await screen.findAllByRole("menuitem")).map((item) => item.textContent?.trim())).toEqual(["Leave club"]);
  });

  it("the Captain edits and answers requests, and cannot leave (FR-46)", async () => {
    onComputer();
    await open({ my_role: "captain" }, waiting);
    expect(button("Approve Ada Güneş")).not.toBeNull();
    fireEvent.click(button("Club options")!);
    expect((await screen.findAllByRole("menuitem")).map((item) => item.textContent?.trim())).toEqual(["Edit club"]);
  });

  it("says so when the club does not exist", async () => {
    answer(json({ error: "Club not found." }, 404));
    await act(async () => void render(<ClubPage id={3} />));
    expect(await screen.findByText("This club does not exist")).toBeDefined();
    expect(button("Try again")).toBeNull();
  });
});

describe("the edit profile form (FR-21)", () => {
  beforeEach(() => saveSession({ token: "t", user: me }));
  const nameField = () => screen.findByRole("textbox", { name: "Full name" });
  const save = () => fireEvent.submit(document.querySelector("form")!);

  it("keeps a mistake at its field and sends nothing", async () => {
    const fetch = answer(json({ user: me }));
    render(<EditProfileForm />);
    fireEvent.change(await nameField(), { target: { value: " " } });
    save();
    const field = await nameField();
    expect(field.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(field.getAttribute("aria-describedby")!)?.textContent).toBe("Enter your full name");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("sends only what changed, and says why saving failed", async () => {
    const fetch = answer(json({ user: me }), json({ error: "Name is not allowed." }, 400));
    render(<EditProfileForm />);
    fireEvent.change(await nameField(), { target: { value: "Deniz Kaya" } });
    save();
    expect((await screen.findByRole("alert")).textContent).toBe("Name is not allowed.");
    expect(JSON.parse(String(fetch.mock.calls[1][1]?.body))).toEqual({ name: "Deniz Kaya" });
  });
});
