// How profile and club data is shown on screen: category colours (the same four
// colours as the logo and the feed stickers), and readable labels.

import type { ClubCategory, ClubKind, MembershipRole } from "./profile";

const TECH = "#2F7FA3";
const SPORTS = "#2F8F6B";
const ARTS = "#B4552D";
const CAREER = "#9A7B3F";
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

export const ROLE: Record<MembershipRole, { label: string; color: string }> = {
  captain: { label: "Captain", color: "#AD512B" },
  manager: { label: "Manager", color: "#1F5F5B" },
  member: { label: "Member", color: "#7A6B5E" },
};

export const KIND: Record<ClubKind, string> = { club: "Club", project_team: "Project team" };

export function studyYearLabel(year: number | null | undefined) {
  if (year === null || year === undefined) return null;
  if (year === 0) return "Prep year";
  const suffix = year === 1 ? "st" : year === 2 ? "nd" : year === 3 ? "rd" : "th";
  return `${year}${suffix} year`;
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
