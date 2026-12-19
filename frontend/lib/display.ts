// How profile, club and event data is shown on screen: category colours and readable labels,
// the same as in the mobile app (mobile/src/display.ts, mobile/src/theme.ts).

import type { EventType } from "./events";
import type { ClubCategory, ClubKind, MembershipRole } from "./profile";

// Darker than the logo's shades, so white text on each one is at least 4.5:1 (NFR-13)
const TECH = "#236B8E";
const SPORTS = "#1F6E52";
const ARTS = "#9A4524";
const CAREER = "#7D6029";
const OTHER = "#1F5F5B";

export const CATEGORY: Record<ClubCategory, { label: string; color: string }> = {
  technology: { label: "Technology", color: TECH },
  engineering: { label: "Engineering", color: TECH },
  science: { label: "Science", color: TECH },
  sports: { label: "Sports", color: SPORTS },
  arts: { label: "Arts", color: ARTS },
  music: { label: "Music", color: ARTS },
  culture: { label: "Culture", color: ARTS },
  career: { label: "Career", color: CAREER },
  entrepreneurship: { label: "Entrepreneurship", color: CAREER },
  social: { label: "Social", color: OTHER },
  other: { label: "Other", color: OTHER },
};

// A category the website does not know yet looks like "Other" instead of breaking the page
export const categoryOf = (category: ClubCategory) => CATEGORY[category] ?? CATEGORY.other;

// "Club · Technology": what stands under a club's name
export const clubLine = (club: { kind: ClubKind; category: ClubCategory }) => `${KIND[club.kind]} · ${categoryOf(club.category).label}`;

export const ROLE: Record<MembershipRole, { label: string; color: string }> = {
  captain: { label: "Captain", color: "#AD512B" },
  manager: { label: "Manager", color: "#1F5F5B" },
  member: { label: "Member", color: "#7A6B5E" },
};

export const KIND: Record<ClubKind, string> = { club: "Club", project_team: "Project team" };

export const EVENT_TYPE: Record<EventType, string> = {
  social: "Social",
  lecture: "Lecture / Talk",
  meeting: "Meeting",
  workshop: "Workshop",
};

// One colour per event type, in the calendar. The category colours above, so white text on each
// one is at least 4.5:1 and the colour itself reads as text on white (NFR-13).
export const EVENT_TYPE_COLOR: Record<EventType, string> = {
  lecture: TECH,
  workshop: SPORTS,
  meeting: CAREER,
  social: ARTS,
};

// What became of a request for a new club; the tone is that of components/ui/badge.tsx
export const REQUEST_STATUS = {
  pending: { label: "Pending", tone: "accent" },
  approved: { label: "Approved", tone: "primary" },
  rejected: { label: "Rejected", tone: "neutral" },
} as const;

// For searching in names that are already on the page: "gunes" finds "Güneş", "isik" finds "Işık"
export const searchKey = (text: string) =>
  text.trim().toLocaleLowerCase("tr").replaceAll("ı", "i").normalize("NFD").replace(/\p{M}/gu, "");

export function membersLabel(count: number) {
  return `${count} ${count === 1 ? "member" : "members"}`;
}

export function studyYearLabel(year: number | null | undefined) {
  if (year === null || year === undefined) return null;
  if (year === 0) return "Prep year";
  const suffix = year === 1 ? "st" : year === 2 ? "nd" : year === 3 ? "rd" : "th";
  return `${year}${suffix} year`;
}

// "Computer Engineering, 3rd year": what stands under a person's name
export function personLine(person: { department: string | null; study_year: number | null }) {
  return [person.department, studyYearLabel(person.study_year)].filter(Boolean).join(", ");
}

// Interests are saved as one text; commas split it into chips.
export function interestList(interests: string | null | undefined) {
  return (interests ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] ?? "?").slice(0, 2);
  return letters.toLocaleUpperCase("tr");
}

export function yearOf(date: string | null) {
  return date ? new Date(date).getFullYear() : null;
}

// Club initials skip words every club has ("İTÜ", "Kulübü", "Team"...), so
// "İTÜ Yapay Zeka Kulübü" becomes "YZ" and not "İK" like every other club.
const COMMON_WORDS = new Set(["itu", "itü", "i̇tü", "kulübü", "kulubu", "club", "team", "takımı", "society", "topluluğu"]);
export function clubInitials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const meaningful = words.filter((word) => !COMMON_WORDS.has(word.toLocaleLowerCase("tr")) && !COMMON_WORDS.has(word.toLowerCase()));
  return initials((meaningful.length > 0 ? meaningful : words).slice(0, 2).join(" "));
}
