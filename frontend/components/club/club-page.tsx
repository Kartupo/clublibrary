"use client";

import { CalendarDays, CalendarPlus, Check, FileText, Image as ImageIcon, LogOut, Pencil, SquarePen, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { useCallback, useState } from "react";

import { ChangeCaptain } from "@/components/admin/change-captain";
import { ClubAbout } from "@/components/club/club-about";
import { ClubEvents } from "@/components/club/club-events";
import { ClubMembers, type MemberAction } from "@/components/club/club-members";
import { EditClubForm } from "@/components/club/edit-club-form";
import { JoinRequests } from "@/components/club/join-requests";
import { PostFeed } from "@/components/post/post-feed";
import { ClubBadge } from "@/components/profile/club-badge";
import { usePhonePage } from "@/components/shell-context";
import { ActionMenu, type MenuAction } from "@/components/ui/action-menu";
import { Badge, RoleChip } from "@/components/ui/badge";
import { ConfirmDialog, type Question } from "@/components/ui/confirm-dialog";
import { Modal } from "@/components/ui/modal";
import { BackButton, barOnPage, Crumb, PhoneBar } from "@/components/ui/phone-bar";
import { PillPanel, PillTabs } from "@/components/ui/pill-tabs";
import { Bone, HeaderSkeleton } from "@/components/ui/skeleton";
import { EmptyState, Notice, StaleNotice, StateView } from "@/components/ui/states";
import { changeClubCaptain } from "@/lib/club-requests";
import {
  canManage,
  decideJoinRequest,
  followClub,
  getClub,
  getJoinRequests,
  handOverCaptain,
  leaveClub,
  removeMember,
  requestToJoin,
  setMemberRole,
  unfollowClub,
  type ClubMember,
} from "@/lib/clubs";
import { categoryOf, KIND, membersLabel } from "@/lib/display";
import { useLeftMessage } from "@/lib/left-message";
import { getClubPosts } from "@/lib/posts";
import { buttons, card } from "@/lib/styles";
import { useAction } from "@/lib/use-action";
import { useMediaQuery } from "@/lib/use-media-query";
import { usePostList } from "@/lib/use-post-list";
import { useRemoteData } from "@/lib/use-remote-data";
import { useSession } from "@/lib/use-session";
import { cn } from "@/lib/utils";

// Club or project team page (WBS-9.2, 10.2, 11.2; wireframe M-14, M-15).
// Everyone sees the profile, posts, upcoming events and members. A student can follow
// and ask to join; a member can leave; the Captain and Managers also see join
// requests, can edit the club and manage members. An administrator only looks, and can
// change the Captain (W-02).
export function ClubPage({ id }: { id: number }) {
  const { session } = useSession();
  const token = session?.token ?? "";
  const validId = Number.isInteger(id) && id > 0;
  const { state, reload, retry } = useRemoteData(token && validId ? `club-${id}` : null, async () => {
    const club = await getClub(token, id);
    return { club, requests: canManage(club.my_role) ? await getJoinRequests(token, id) : [] };
  });

  // Only once the club is there: the posts of a club that does not exist are not asked for
  const posts = usePostList(state.status === "ready" ? `club-posts-${id}` : null, (page) => getClubPosts(token, id, page));

  const isAdmin = session?.user.is_admin ?? false;
  usePhonePage({ bar: isAdmin });
  const wide = useMediaQuery("(min-width: 1024px)");
  const back = <BackButton fallback="/clubs" />;
  const [tab, setTab] = useState<"posts" | "events" | "members">("posts");
  const { busy, feedback, run, setFeedback } = useAction();
  // "Your post is published.", from the window over this page, or an event of the club was deleted
  useLeftMessage(
    useCallback(
      (message) => {
        setFeedback(message);
        requestAnimationFrame(() => window.scrollTo({ top: 0 }));
      },
      [setFeedback],
    ),
  );
  const [question, setQuestion] = useState<Question | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  if (!validId || state.status !== "ready") {
    return (
      <>
        {isAdmin ? <Crumb href="/admin/clubs">Clubs</Crumb> : <PhoneBar className={barOnPage} title="Club" heading="p" start={back} />}
        <StateView
          state={validId ? state : { status: "error", reason: "not_found", message: "" }}
          onRetry={retry}
          loadingLabel="Loading the club"
          failedTitle="Could not load the club"
          missingTitle="This club does not exist"
          skeleton={<ClubSkeleton />}
        />
      </>
    );
  }

  const { club, requests } = state.data;
  const role = club.my_role === "student" || club.my_role === "admin" ? null : club.my_role;
  const manages = canManage(club.my_role);

  // Runs one action and loads the page again, so the message appears together with the new state
  const act = (key: string, action: () => Promise<unknown>, done: string) =>
    run(key, async () => {
      await action();
      await reload();
    }, done);

  // The same for something that is asked first
  function ask(next: Omit<Question, "onDone">, done: string) {
    setFeedback(null);
    setQuestion({
      ...next,
      onDone: () => {
        setFeedback({ ok: true, text: done });
        void reload();
      },
    });
  }

  function memberAction(action: MemberAction, member: ClubMember) {
    const first = member.name.split(" ")[0];
    if (action === "make-manager") {
      ask(
        {
          title: `Make ${first} a manager?`,
          text: "Managers can edit the club page, manage events and posts, approve join requests and remove members.",
          button: "Make manager",
          action: () => setMemberRole(token, club.id, member.user_id, "manager"),
        },
        `${member.name} is now a manager.`,
      );
    } else if (action === "make-member") {
      ask(
        {
          title: `Make ${first} a regular member?`,
          text: "They will no longer be able to manage the club.",
          button: "Make member",
          action: () => setMemberRole(token, club.id, member.user_id, "member"),
        },
        `${member.name} is now a member.`,
      );
    } else if (action === "make-captain") {
      ask(
        {
          title: `Hand over the captain role to ${first}?`,
          text: `${member.name} becomes the Captain and you become a regular member. Only the new Captain can undo this.`,
          button: "Hand over",
          danger: true,
          action: () => handOverCaptain(token, club.id, member.user_id),
        },
        `${member.name} is the new Captain.`,
      );
    } else {
      ask(
        {
          title: `Remove ${first} from the club?`,
          text: "They lose member access and their answers to upcoming member-only events are removed. They can ask to join again.",
          button: "Remove",
          danger: true,
          action: () => removeMember(token, club.id, member.user_id),
        },
        `${member.name} was removed from the club.`,
      );
    }
  }

  // Edit for the Captain and Managers, Leave for everyone in the club but the Captain (FR-42, FR-46)
  const menu: MenuAction[] = [];
  if (manages) menu.push({ label: "Edit club", icon: Pencil, onSelect: () => setEditing(true) });
  if (role === "member" || role === "manager") {
    menu.push({
      label: "Leave club",
      icon: LogOut,
      destructive: true,
      onSelect: () =>
        ask(
          {
            title: `Leave ${club.name}?`,
            text: "Your answers to the club's upcoming member-only events will be removed. You can ask to join again later.",
            button: "Leave club",
            danger: true,
            action: () => leaveClub(token, club.id),
          },
          `You left ${club.name}.`,
        ),
    });
  }

  // Beside Follow on a computer, in the bar at the top on phones
  const options = (
    <ActionMenu
      label="Club options"
      actions={menu}
      note={role === "captain" ? "To leave the club, hand over the Captain role to another member first." : undefined}
      className={wide ? undefined : "border-transparent"}
    />
  );

  const newPost = (text: string) => (
    <Link href={`/posts/new?club=${club.id}`} scroll={false} className={buttons.primary}>
      <SquarePen className="size-4" aria-hidden /> {text}
    </Link>
  );
  const newEvent = (text: string) => (
    <Link href={`/clubs/${club.id}/events/new`} className={buttons.primary}>
      <CalendarPlus className="size-4" aria-hidden /> {text}
    </Link>
  );
  const line = `${KIND[club.kind]}, ${categoryOf(club.category).label}, ${membersLabel(club.member_count)}`;
  const about = wide ? null : <ClubAbout club={club} folded />;
  // On a computer they stand beside the posts. Phones have no room for that, and an administrator has
  // the Captain's card there: for them the members are a tab, as in the app.
  const membersTab = !wide || isAdmin;
  const members = (
    <>
      {manages ? (
        <JoinRequests
          requests={requests}
          busy={busy !== null}
          onDecide={(request, decision) =>
            act(
              `${decision}-${request.id}`,
              () => decideJoinRequest(token, club.id, request.id, decision),
              decision === "approve" ? `${request.user.name} is now a member.` : `Request from ${request.user.name} rejected.`,
            )
          }
        />
      ) : null}
      <ClubMembers
        members={club.members}
        memberCount={club.member_count}
        hiddenCount={club.hidden_member_count ?? 0}
        viewerRole={role}
        viewerId={session?.user.id ?? 0}
        onAction={memberAction}
      />
    </>
  );
  const captain = isAdmin ? (
    <ChangeCaptain
      members={club.members}
      busy={busy !== null}
      onChange={(member) => act("captain", () => changeClubCaptain(token, club.id, member.user_id), `${member.name} is the new Captain of ${club.name}.`)}
    />
  ) : null;

  return (
    <div className="flex flex-col gap-6">
      {isAdmin ? (
        <>
          <Crumb href="/admin/clubs" className="-mb-4">
            Clubs
          </Crumb>
          <section className={cn(card, "flex flex-col gap-4 p-5")}>
            <div className="flex flex-wrap items-center gap-4">
              <ClubBadge club={club} size={wide ? 72 : 56} />
              <div className="min-w-0 flex-1">
                <h1 className="font-display text-[21px] leading-tight tracking-[-0.025em] break-words lg:text-[26px]">{club.name}</h1>
                <p className="mt-1 text-sm text-muted-foreground">{line}</p>
              </div>
              {wide ? <Badge>Read only</Badge> : null}
            </div>
            {about}
          </section>
        </>
      ) : (
        <>
          {wide ? null : <PhoneBar className={cn(barOnPage, "mb-0")} title={club.name} heading="p" start={back} end={options} />}
          <section className={cn(card, "relative overflow-hidden px-5 pb-6 sm:px-7")}>
            <div aria-hidden className="dot-band absolute inset-x-0 top-0 h-[92px]" style={{ ["--dot" as string]: categoryOf(club.category).color }} />
            <div className="relative flex flex-col gap-5 pt-10 md:flex-row md:items-end md:gap-x-7 md:max-lg:flex-wrap">
              <ClubBadge club={club} size={124} className="border-[6px] border-white text-[40px] shadow-raised" />
              <div className="min-w-0 flex-1">
                <h1 className="font-display text-[28px] leading-tight tracking-[-0.025em] break-words sm:text-[32px]">{club.name}</h1>
                <p className="mt-1 text-muted-foreground">{line}</p>
              </div>
              {about ? <div className="md:order-last md:w-full empty:hidden">{about}</div> : null}
              <div className="flex flex-wrap items-center gap-2.5">
                {role ? <RoleChip role={role} /> : null}
                {club.my_role === "student" && !club.has_pending_membership_request ? (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => act("join", () => requestToJoin(token, club.id), "Request sent. The Captain or a Manager will decide.")}
                    className={buttons.primary}
                  >
                    Request to join
                  </button>
                ) : null}
                {club.has_pending_membership_request ? (
                  <span className="inline-flex h-11 items-center rounded-xl border-2 border-dashed border-hairline px-4 text-sm font-bold text-muted-foreground lg:h-10">Request sent</span>
                ) : null}
                <button
                  type="button"
                  disabled={busy !== null}
                  aria-pressed={club.is_following}
                  aria-label={`Follow ${club.name}`}
                  onClick={() =>
                    club.is_following
                      ? act("follow", () => unfollowClub(token, club.id), `You no longer follow ${club.name}.`)
                      : act("follow", () => followClub(token, club.id), `You follow ${club.name}. Its posts and public events now show in your feed and calendar.`)
                  }
                  className={buttons.outline}
                >
                  {club.is_following ? <Check className="size-4" aria-hidden /> : <UserPlus className="size-4" aria-hidden />}
                  {club.is_following ? "Following" : "Follow"}
                </button>
                {wide ? options : null}
              </div>
            </div>
          </section>
        </>
      )}

      <Notice feedback={feedback} />
      <StaleNotice state={state} onRetry={reload} />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        {wide ? null : captain}
        <div className="min-w-0">
          <PillTabs
            label="Club content"
            value={tab === "members" && !membersTab ? "posts" : tab}
            onChange={setTab}
            action={manages && tab !== "members" ? (tab === "events" ? newEvent("New event") : newPost("New post")) : undefined}
            tabs={[
              { value: "posts", label: "Posts", icon: ImageIcon },
              { value: "events", label: "Events", icon: CalendarDays, count: club.upcoming_events.length },
              ...(membersTab ? [{ value: "members" as const, label: "Members", icon: Users, count: club.member_count, waiting: requests.length }] : []),
            ]}
          >
            <PillPanel value="posts" keepMounted>
              <PostFeed
                list={posts}
                canLike={!isAdmin}
                showClub={false}
                empty={
                  <EmptyState
                    icon={FileText}
                    title="No posts yet"
                    message={manages ? "Share news, photos and videos with your members and followers." : "This club has not posted anything yet."}
                    action={manages ? newPost("Write the first post") : undefined}
                  />
                }
              />
            </PillPanel>
            <PillPanel value="events">
              <ClubEvents
                events={club.upcoming_events}
                past={club.past_events ?? []}
                canJoin={club.my_role === "student" && !club.has_pending_membership_request}
                create={manages ? newEvent("Create an event") : undefined}
              />
            </PillPanel>
            {membersTab ? (
              <PillPanel value="members" className="flex flex-col gap-6">
                {members}
              </PillPanel>
            ) : null}
          </PillTabs>
        </div>

        {wide ? (
          <aside className="flex min-w-0 flex-col gap-6">
            {captain}
            <section aria-labelledby="about" className={cn(card, "p-5")}>
              <h2 id="about" className="mb-2 font-display text-[17px] tracking-[-0.02em]">
                About
              </h2>
              <ClubAbout club={club} />
            </section>
            {membersTab ? null : members}
          </aside>
        ) : null}
      </div>

      <ConfirmDialog question={question} onClose={() => setQuestion(null)} />

      <Modal open={editing} onClose={() => setEditing(false)} title="Edit club" closeOnBackdrop={false} locked={saving}>
        <EditClubForm
          club={club}
          token={token}
          onBusy={setSaving}
          onCancel={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            setFeedback({ ok: true, text: "Club page updated." });
            void reload();
          }}
        />
      </Modal>
    </div>
  );
}

function ClubSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <HeaderSkeleton />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div>
          <div className="mb-4 flex gap-2">
            <Bone className="h-10 w-24 rounded-full" />
            <Bone className="h-10 w-24 rounded-full" />
          </div>
          <Bone className="h-40 rounded-[18px]" />
        </div>
        <Bone className="h-40 rounded-[18px]" />
      </div>
    </div>
  );
}
