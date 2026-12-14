"use client";

import { CalendarDays, Image as ImageIcon, TrendingUp, Users } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";

import { ClubTile } from "@/components/club/club-tile";
import { Filters } from "@/components/discover/filters";
import { EventRow } from "@/components/event/event-row";
import { PostFeed } from "@/components/post/post-feed";
import { usePhonePage } from "@/components/shell-context";
import { PagedList } from "@/components/ui/paged-list";
import { barOnPage, PhoneBar } from "@/components/ui/phone-bar";
import { PillPanel, PillTabs } from "@/components/ui/pill-tabs";
import { Bone, RowSkeleton } from "@/components/ui/skeleton";
import { EmptyState, Notice } from "@/components/ui/states";
import {
  discoverClubs,
  discoverEvents,
  discoverPosts,
  filtersFromUrl,
  filtersToUrl,
  hasActiveFilters,
  type DiscoverClub,
  type DiscoverEvent,
  type DiscoverFilters,
  type DiscoverTab,
} from "@/lib/discover";
import { useLeftMessage } from "@/lib/left-message";
import { buttons } from "@/lib/styles";
import { useAction } from "@/lib/use-action";
import { usePagedList } from "@/lib/use-paged-list";
import { usePostList } from "@/lib/use-post-list";
import { useSession } from "@/lib/use-session";
import { useTypedQuery } from "@/lib/use-typed-query";

const ONE: Record<DiscoverTab, string> = { clubs: "club", events: "event", posts: "post" };

// What the server is asked for: only what the shown tab can be narrowed by
function usedBy(filters: DiscoverFilters): DiscoverFilters {
  const { tab, query, kind, eventType, category } = filters;
  return { tab, category, query: tab === "posts" ? "" : query, kind: tab === "clubs" ? kind : null, eventType: tab === "events" ? eventType : null };
}

// Discover (M-09, FR-75 to FR-79): all clubs and project teams, upcoming public events, and popular
// posts with the most liked first. The tab and the filters are in the address, so Back, reload and
// a shared link keep them.
export function Discover() {
  usePhonePage({ bar: false });
  const { session } = useSession();
  const token = session?.token ?? "";
  // The address is that of the whole website: under the window of a post it is the post's. This page
  // then keeps what it last had.
  const isHere = usePathname() === "/discover";
  const now = useSearchParams().toString();
  const [address, setAddress] = useState(now);
  if (isHere && now !== address) setAddress(now);
  const filters = filtersFromUrl(new URLSearchParams(address));
  // In place of the last address: Back leaves Discover, whatever was chosen on it. From the address
  // itself and not from `filters`: after two quick changes those may still be the old ones.
  const change = (next: Partial<DiscoverFilters>) =>
    window.history.replaceState(null, "", `/discover${filtersToUrl({ ...filtersFromUrl(new URLSearchParams(window.location.search)), ...next })}`);
  const { text, setText, searched } = useTypedQuery(filters.query, (query) => change({ query }));

  const { tab } = filters;
  const used = usedBy(filters);
  const key = (shown: DiscoverTab) => (token && tab === shown ? `discover${filtersToUrl(used)}` : null);
  const clubs = usePagedList<DiscoverClub>(key("clubs"), async (page) => {
    const answer = await discoverClubs(token, used, page);
    return { items: answer.clubs, hasNext: answer.has_next, total: answer.total };
  });
  const events = usePagedList<DiscoverEvent>(key("events"), async (page) => {
    const answer = await discoverEvents(token, used, page);
    return { items: answer.events, hasNext: answer.has_next, total: answer.total };
  });
  const posts = usePostList(key("posts"), (page) => discoverPosts(token, used, page));

  const { total, loading } = { clubs, events, posts }[tab];
  // Not while the typed word still waits: the number is that of the list before
  const results = total === null || loading || (tab !== "posts" && !searched) ? null : `${total} ${ONE[tab]}${total === 1 ? "" : "s"}`;
  const narrowed = hasActiveFilters(filters);
  // Only what narrows this tab; the filters of the others stay as they were
  const page = useRef<HTMLDivElement>(null);
  const reset = () => {
    // The button that was pressed goes with the filters
    const find = (what: string) => page.current?.querySelector<HTMLElement>(what);
    (find('input[type="search"]') ?? find('[role="tab"][aria-selected="true"]'))?.focus();
    if (tab !== "posts") setText("");
    change({ category: null, ...(tab === "clubs" ? { kind: null, query: "" } : tab === "events" ? { eventType: null, query: "" } : {}) });
  };
  const resetButton = (
    <button type="button" onClick={reset} className={buttons.outline}>
      Reset filters
    </button>
  );

  const { feedback, setFeedback } = useAction();
  useLeftMessage(setFeedback); // an event that was opened here was deleted

  return (
    <div ref={page}>
      <PhoneBar className={barOnPage} title="Discover" />
      <h1 className="mb-5 font-display text-[28px] leading-tight tracking-[-0.02em] max-lg:hidden">Discover</h1>
      <Notice feedback={feedback} className="mb-5" />
      <PillTabs
        label="What to discover"
        value={tab}
        onChange={(next) => change({ tab: next })}
        tabs={[
          { value: "clubs", label: "Clubs", icon: Users },
          { value: "events", label: "Events", icon: CalendarDays },
          { value: "posts", label: "Posts", icon: ImageIcon },
        ]}
      >
        <Filters filters={filters} text={text} onType={setText} onChange={change} onReset={reset} results={results} />
        <div className="mt-3 mb-2.5 flex min-h-10 items-center justify-between gap-3">
          <p role="status" className="text-sm font-semibold text-muted-foreground">
            {tab === "posts" && results ? `${results}, the most liked first` : results}
          </p>
          {narrowed ? (
            <button type="button" onClick={reset} className={buttons.quiet}>
              Reset filters
            </button>
          ) : null}
        </div>

        <PillPanel value="clubs">
          <PagedList
            list={clubs}
            what="clubs"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 min-[73.75rem]:grid-cols-3"
            skeleton={[0, 1, 2].map((index) => (
              <Bone key={index} className="h-44 rounded-[18px]" />
            ))}
            empty={
              <EmptyState
                icon={Users}
                title={narrowed ? "No matching clubs or project teams" : "No clubs available yet"}
                message={narrowed ? "Try a different search word, type, or category." : "Approved clubs and project teams will appear here."}
                action={narrowed ? resetButton : undefined}
              />
            }
          >
            {(club) => (
              <ClubTile
                key={club.id}
                club={club}
                token={token}
                onFollowed={(id, following) => clubs.setItems((items) => items.map((item) => (item.id === id ? { ...item, is_following: following } : item)))}
              />
            )}
          </PagedList>
        </PillPanel>
        <PillPanel value="events">
          <PagedList
            list={events}
            what="events"
            className="grid grid-cols-1 gap-2.5 lg:grid-cols-2 lg:gap-3"
            skeleton={[0, 1, 2, 3].map((index) => (
              <RowSkeleton key={index} />
            ))}
            empty={
              <EmptyState
                icon={CalendarDays}
                title={narrowed ? "No matching upcoming events" : "No upcoming public events"}
                message={narrowed ? "Try another search word, event type, or category." : "Public campus talks, workshops, and socials will appear here."}
                action={narrowed ? resetButton : undefined}
              />
            }
          >
            {(event) => <EventRow key={event.id} event={event} clubName={event.club.name} going={event.my_rsvp === "going"} />}
          </PagedList>
        </PillPanel>
        <PillPanel value="posts" className="max-w-[620px]">
          <PostFeed
            list={posts}
            canLike
            empty={
              <EmptyState
                icon={TrendingUp}
                title={narrowed ? "No posts in this category" : "No popular posts yet"}
                message={narrowed ? "Switch category to browse posts from other clubs." : "Posts published by clubs and project teams will appear here, ranked by likes."}
                action={narrowed ? resetButton : undefined}
              />
            }
          />
        </PillPanel>
      </PillTabs>
    </div>
  );
}
