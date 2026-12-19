import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { WrappedStory } from "@/components/wrapped/wrapped-story";
import type { Wrapped } from "@/lib/wrapped";

// Motion reads "reduce motion" once, the first time it is asked, so this has a file of its own
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), back: vi.fn() }), usePathname: () => "/wrapped" }));

const month: Wrapped = {
  month: "2026-12",
  is_current_month: true,
  events: { going: 16, attended: 4, upcoming: 12, hours: 41.5, clubs: 7, list: [] },
  top_club: null,
  busiest_weekday: null,
  favourite_type: null,
  joined_clubs: [],
  followed_clubs: [],
  likes: 0,
  comments: 0,
};

beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("reduce"), media: query, addEventListener() {}, removeEventListener() {} }));
});

describe("Wrapped for someone who asked for less motion", () => {
  it("does not turn the cards on its own, and has no clock to pause", async () => {
    render(<WrappedStory wrapped={month} name="Deniz" onClose={() => {}} onMonth={() => {}} seconds={0.05} />);
    await new Promise((done) => setTimeout(done, 300));
    expect(screen.getByText("Card 1 of 4")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Pause" })).toBeNull();
  });

  it("shows the numbers at once instead of counting", () => {
    render(<WrappedStory wrapped={month} name="Deniz" onClose={() => {}} onMonth={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Next card" }));
    const shown = screen.getAllByText("16").find((element) => element.getAttribute("aria-hidden") === "true");
    expect(shown).toBeDefined();
  });
});
