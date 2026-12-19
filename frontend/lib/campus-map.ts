// Where an event is, on a map. Locations are free text ("MED A-101", "EEB 2104 Robotics Lab"), which
// Google Maps cannot place on its own: it does not know İTÜ's building short names. So a table of
// İTÜ places is looked up first. A location that names one is pinned at that place's coordinates,
// taken from OpenStreetMap; a place OpenStreetMap does not have is searched for by its full name.
// Any other location is passed to Google Maps as a search.
// The map is Google Maps' embed frame and the button opens Google Maps: neither needs a key.

export type CampusPlace = {
  name: string; // shown under the map
  words: string[]; // any of these, as whole words, in a location means this place
} & ({ at: [number, number] } | { search: string }); // latitude and longitude, or what to search for

export type MapTarget = { kind: "place"; place: CampusPlace } | { kind: "search"; query: string };

// Buildings come before the campus they stand on, so "MED A-101, Ayazağa Kampüsü" is MED
export const CAMPUS_PLACES: CampusPlace[] = [
  // Ayazağa: MED is three buildings, Merkezî Derslik A, B and C; "MED A-101" is room 101 in A
  { name: "Merkezî Derslik A (MED A), Ayazağa", words: ["med a", "merkezi derslik a"], at: [41.105531, 29.023477] },
  { name: "Merkezî Derslik B (MED B), Ayazağa", words: ["med b", "merkezi derslik b"], at: [41.102663, 29.028092] },
  { name: "Merkezî Derslik C (MED C), Ayazağa", words: ["med c", "merkezi derslik c"], at: [41.103794, 29.018593] },
  { name: "Merkezî Derslik (MED), Ayazağa", words: ["med", "merkezi derslik"], at: [41.104759, 29.023448] }, // its stop, among the three
  { name: "Elektrik-Elektronik Fakültesi (EEB), Ayazağa", words: ["eeb", "elektrik elektronik"], at: [41.104051, 29.024555] },
  { name: "Bilgisayar ve Bilişim Fakültesi (BBF), Ayazağa", words: ["bbf", "bilgisayar ve bilisim"], at: [41.103129, 29.025859] },
  { name: "Uçak ve Uzay Bilimleri Fakültesi, Ayazağa", words: ["uubf", "ucak ve uzay"], at: [41.101187, 29.021975] },
  { name: "Süleyman Demirel Kültür Merkezi (SDKM), Ayazağa", words: ["sdkm", "suleyman demirel"], at: [41.107062, 29.023066] },
  { name: "Mustafa İnan Kütüphanesi, Ayazağa", words: ["mustafa inan"], at: [41.103681, 29.021149] },
  { name: "İTÜ Stadyumu, Ayazağa", words: ["stadyum", "stadyumu", "stadium"], at: [41.101601, 29.023341] },
  { name: "Gölet, Ayazağa", words: ["golet"], at: [41.102516, 29.030821] },
  { name: "Arı Teknokent, Arı 1–2, Ayazağa", words: ["ari 1", "ari 2"], at: [41.106362, 29.015339] },
  { name: "İTÜ Arı Teknokent, Ayazağa", words: ["teknokent"], search: "İTÜ Arı Teknokent" },
  { name: "İTÜ Çekirdek, Ayazağa", words: ["cekirdek"], search: "İTÜ Çekirdek" },
  // Other campuses, and Ayazağa when no building is named
  { name: "Taşkışla, İTÜ Mimarlık Fakültesi", words: ["taskisla", "mimarlik fakultesi"], at: [41.0411, 28.990226] },
  { name: "Maçka Kampüsü, İTÜ İşletme Fakültesi", words: ["macka", "isletme fakultesi"], at: [41.044077, 28.995947] },
  { name: "İTÜ Gümüşsuyu Kampüsü", words: ["gumussuyu"], search: "İTÜ Gümüşsuyu Kampüsü Makina Fakültesi" },
  { name: "İTÜ Denizcilik Fakültesi, Tuzla", words: ["denizcilik", "tuzla"], search: "İTÜ Denizcilik Fakültesi Tuzla" },
  { name: "İTÜ Ayazağa Kampüsü", words: ["ayazaga"], search: "İTÜ Ayazağa Kampüsü" },
  // Off campus, where clubs often meet: the sailing club's marina
  { name: "Setur Kalamış Marina, Kadıköy", words: ["kalamis"], at: [40.976369, 29.037255] },
];

// "Gölet", "GÖLET" and "golet" read the same; İ and ı too
export function simplify(text: string): string {
  return text
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const hasWords = (text: string, words: string) => ` ${text} `.includes(` ${words} `);

export function findPlace(location: string): CampusPlace | null {
  const text = simplify(location);
  if (!text) return null;
  return CAMPUS_PLACES.find((place) => place.words.some((word) => hasWords(text, simplify(word)))) ?? null;
}

export function mapTarget(location: string | null | undefined): MapTarget | null {
  const text = location?.trim();
  if (!text) return null;
  const place = findPlace(text);
  return place ? { kind: "place", place } : { kind: "search", query: `${text}, İstanbul` };
}

const where = (target: MapTarget) => (target.kind === "search" ? target.query : "at" in target.place ? target.place.at.join(",") : target.place.search);
const pinned = (target: MapTarget) => target.kind === "place" && "at" in target.place;

// The map drawn in the page
export function mapEmbedUrl(target: MapTarget): string {
  const params = new URLSearchParams({ q: where(target), z: pinned(target) ? "17" : "15", hl: "en", output: "embed" });
  return `https://www.google.com/maps?${params}`;
}

// Google Maps' own link for a search or a point (https://developers.google.com/maps/documentation/urls)
export function mapOpenUrl(target: MapTarget): string {
  return `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: where(target) })}`;
}
