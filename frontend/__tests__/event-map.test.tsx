import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { EventMap } from "@/components/event/event-map";
import { EventPage } from "@/components/event/event-page";
import { CAMPUS_PLACES, findPlace, mapEmbedUrl, mapOpenUrl, mapTarget, simplify } from "@/lib/campus-map";
import type { EventDetail } from "@/lib/events";
import { saveSession } from "@/lib/session";

import { club, json } from "./helpers";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/events/1",
}));

const nameOf = (location: string) => findPlace(location)?.name ?? null;
const params = (url: string) => new URL(url).searchParams;

describe("finding the İTÜ place an event is at", () => {
  it("reads Turkish letters and capitals alike", () => {
    expect(simplify("İTÜ GÖLET Amfi")).toBe("itu golet amfi");
    expect(simplify("Işık, Çekirdek; Şişli-Ağaç")).toBe("isik cekirdek sisli agac");
    expect(nameOf("itu golet")).toBe(nameOf("İTÜ Gölet"));
  });

  it("knows which MED building a room is in", () => {
    expect(nameOf("MED A-101, Ayazağa Kampüsü")).toBe("Merkezî Derslik A (MED A), Ayazağa");
    expect(nameOf("MED B-204")).toBe("Merkezî Derslik B (MED B), Ayazağa");
    expect(nameOf("med c 12")).toBe("Merkezî Derslik C (MED C), Ayazağa");
    expect(nameOf("MED Fuaye")).toBe("Merkezî Derslik (MED), Ayazağa");
  });

  it("finds buildings by their short names and their full names", () => {
    expect(nameOf("EEB 2104 Robotics Lab")).toBe(nameOf("Elektrik-Elektronik Fakültesi"));
    expect(nameOf("BBF Lab 3102")).toBe(nameOf("Bilgisayar ve Bilişim Fakültesi Amfi"));
    expect(nameOf("SDKM Konser Salonu")).toBe(nameOf("Süleyman Demirel Kültür Merkezi"));
    expect(nameOf("Uçak ve Uzay Bilimleri Lab 204")).toBe("Uçak ve Uzay Bilimleri Fakültesi, Ayazağa");
    expect(nameOf("Mustafa İnan Kütüphanesi Önü")).toBe("Mustafa İnan Kütüphanesi, Ayazağa");
    expect(nameOf("Ayazağa Stadyum Sahası")).toBe("İTÜ Stadyumu, Ayazağa");
  });

  it("prefers the building to the campus it stands on", () => {
    expect(nameOf("EEB 1302, Ayazağa Kampüsü")).toBe("Elektrik-Elektronik Fakültesi (EEB), Ayazağa");
    expect(nameOf("Arı Teknokent Arı-1 Etkinlik Alanı")).toBe("Arı Teknokent, Arı 1–2, Ayazağa");
    expect(nameOf("Teknokent Arı-3 Atölye")).toBe("İTÜ Arı Teknokent, Ayazağa");
    expect(nameOf("Ayazağa Güneş Arabası Atölyesi")).toBe("İTÜ Ayazağa Kampüsü");
  });

  it("knows the other campuses", () => {
    expect(nameOf("Taşkışla 109 Nolu Salon")).toBe("Taşkışla, İTÜ Mimarlık Fakültesi");
    expect(nameOf("Maçka Kampüsü Bahçesi")).toBe("Maçka Kampüsü, İTÜ İşletme Fakültesi");
    expect(nameOf("Gümüşsuyu Makina Fakültesi Amfi")).toBe("İTÜ Gümüşsuyu Kampüsü");
    expect(nameOf("İTÜ Denizcilik Fakültesi, Tuzla")).toBe("İTÜ Denizcilik Fakültesi, Tuzla");
  });

  it("matches whole words only", () => {
    expect(findPlace("Medya Merkezi")).toBeNull(); // not MED
    expect(findPlace("Kafe Ebb")).toBeNull(); // not EEB
    expect(findPlace("Teknokentler Buluşması")).toBeNull();
  });

  it("has every place in or near İstanbul, each with a point or a search", () => {
    for (const place of CAMPUS_PLACES) {
      expect(place.words.length).toBeGreaterThan(0);
      if ("at" in place) {
        const [lat, lng] = place.at;
        expect(lat).toBeGreaterThan(40.8);
        expect(lat).toBeLessThan(41.2);
        expect(lng).toBeGreaterThan(28.9);
        expect(lng).toBeLessThan(29.4);
      } else {
        expect(place.search).toMatch(/İTÜ/);
      }
    }
  });
});

describe("the map links", () => {
  it("pins a known building at its coordinates", () => {
    const target = mapTarget("MED A-101")!;
    expect(target.kind).toBe("place");
    const embed = new URL(mapEmbedUrl(target));
    expect(embed.origin + embed.pathname).toBe("https://www.google.com/maps");
    expect(embed.searchParams.get("q")).toBe("41.105531,29.023477");
    expect(embed.searchParams.get("z")).toBe("17");
    expect(embed.searchParams.get("output")).toBe("embed");
    expect(mapOpenUrl(target)).toBe("https://www.google.com/maps/search/?api=1&query=41.105531%2C29.023477");
  });

  it("searches for a known place by its full name when it has no point", () => {
    const target = mapTarget("İTÜ Çekirdek Konferans Salonu")!;
    expect(params(mapEmbedUrl(target)).get("q")).toBe("İTÜ Çekirdek");
    expect(params(mapEmbedUrl(target)).get("z")).toBe("15");
    expect(params(mapOpenUrl(target)).get("query")).toBe("İTÜ Çekirdek");
  });

  it("searches for any other place as it was written, in İstanbul", () => {
    const target = mapTarget("  Belgrad Ormanı Neşetsuyu Girişi ")!;
    expect(target).toEqual({ kind: "search", query: "Belgrad Ormanı Neşetsuyu Girişi, İstanbul" });
    expect(params(mapEmbedUrl(target)).get("q")).toBe("Belgrad Ormanı Neşetsuyu Girişi, İstanbul");
    expect(params(mapOpenUrl(target)).get("api")).toBe("1");
  });

  it("has no map without a place", () => {
    expect(mapTarget("")).toBeNull();
    expect(mapTarget("   ")).toBeNull();
    expect(mapTarget(null)).toBeNull();
    expect(mapTarget(undefined)).toBeNull();
  });
});

describe("the map under an event", () => {
  it("shows the building it pinned and opens Google Maps in a new tab", () => {
    render(<EventMap location="EEB 2104 Robotics Lab" />);
    const frame = screen.getByTitle("Map: Elektrik-Elektronik Fakültesi (EEB), Ayazağa");
    expect(frame.tagName).toBe("IFRAME");
    expect(frame.getAttribute("src")).toBe(mapEmbedUrl(mapTarget("EEB 2104 Robotics Lab")!));
    expect(frame.getAttribute("loading")).toBe("lazy");
    expect(screen.getByText("Elektrik-Elektronik Fakültesi (EEB), Ayazağa")).toBeTruthy();
    const open = screen.getByRole("link", { name: "Open in Google Maps (opens in a new tab)" });
    expect(open.getAttribute("href")).toBe(mapOpenUrl(mapTarget("EEB 2104 Robotics Lab")!));
    expect(open.getAttribute("target")).toBe("_blank");
    expect(open.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("says when the place was searched for", () => {
    render(<EventMap location="Belgrad Ormanı" />);
    expect(screen.getByTitle("Map: Belgrad Ormanı")).toBeTruthy();
    expect(screen.getByText("Shown by a Google Maps search for the place")).toBeTruthy();
  });

  it("draws nothing without a place", () => {
    const { container } = render(<EventMap location="" />);
    expect(container.innerHTML).toBe("");
  });
});

describe("the event page's map", () => {
  beforeEach(() => {
    saveSession({
      token: "t",
      user: {
        id: 9,
        email: "a@itu.edu.tr",
        name: "Deniz Arslan",
        verified: true,
        is_admin: false,
        department: null,
        study_year: null,
        interests: null,
        photo_url: null,
        club_visibility: "hidden",
        created_at: null,
      },
    });
  });

  it("shows where the event is", async () => {
    const event: EventDetail = {
      id: 1,
      club_id: club.id,
      title: "Robot night",
      description: "Bring a laptop.",
      event_type: "workshop",
      starts_at: "2099-12-16T15:00:00Z",
      ends_at: "2099-12-16T17:00:00Z",
      location: "MED B-204",
      visibility: "public",
      club,
      my_rsvp: null,
      rsvp_counts: { going: 0, not_going: 0 },
      going: [],
      not_going: [],
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.endsWith("/events/1")) return json({ event });
        if (url.endsWith("/clubs/3/my-role")) return json({ role: "student" });
        throw new Error(`No answer for ${url}`);
      }),
    );
    render(<EventPage id={1} />);
    await screen.findByRole("heading", { level: 1, name: "Robot night" });
    expect(screen.getByTitle("Map: Merkezî Derslik B (MED B), Ayazağa")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Open in Google Maps/ })).toBeTruthy();
  });
});
