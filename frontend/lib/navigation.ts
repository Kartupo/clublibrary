// Where the website goes after log in, and back.

type Viewer = { is_admin: boolean } | null | undefined;

// The home feed (FR-13). An administrator has none (FR-40) and starts with the club requests.
export const startPage = (user: Viewer) => (user?.is_admin ? "/admin/requests" : "/home");

// An administrator has no feed, calendar, clubs or profile page (FR-39, FR-40): for them there are
// the pages in /admin, and one club, post, event or person at a time. Nobody else opens /admin. The
// server refuses the rest anyway; this only spares the user a page that cannot show anything.
export function mayOpen(user: Viewer, pathname: string): boolean {
  const forAdmins = /^\/admin(\/|$)/.test(pathname);
  if (!user?.is_admin) return !forAdmins;
  return forAdmins || /^\/(clubs|posts|events|users)\/\d+$/.test(pathname);
}

// The page that asked for log in (/login?next=/clubs/3), or `start`. Only addresses of this
// site are followed: "//evil.com" and "/\evil.com" both mean another site to a browser.
export function safeNextPath(next: string | null | undefined, origin: string, start: string): string {
  if (!next?.startsWith("/")) return start;
  try {
    const url = new URL(next, origin);
    if (url.origin !== origin) return start;
    // "/.//evil.com" is an address of this site, but what is left of it, "//evil.com", is not
    if (url.pathname.startsWith("//")) return start;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return start;
  }
}

// The browser's own list of the pages before and after this one. Older browsers do not have it.
type Navigation = { canGoBack: boolean; currentEntry: { index: number } | null; entries(): { url: string | null }[] };
const navigationOf = (from: object) => (from as { navigation?: Navigation }).navigation;

// Whether the page before this one is also a page of this website. Not every browser can say so;
// those only know whether there is a page before at all.
export function canGoBack(): boolean {
  return navigationOf(window)?.canGoBack ?? window.history.length > 1;
}

// Whether the page before this one is this one of ours
export function cameFrom(path: string): boolean {
  const navigation = navigationOf(window);
  if (!navigation?.currentEntry) return false;
  const before = navigation.entries()[navigation.currentEntry.index - 1]?.url;
  return Boolean(before) && new URL(before as string).pathname === path;
}
