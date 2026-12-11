"use client";

import { Check, Pencil, UserPlus } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";

import { Avatar } from "@/components/avatar";
import { ClubEvents } from "@/components/club/club-events";
import { ClubMembers, type MemberAction } from "@/components/club/club-members";
import { ClubBadge } from "@/components/profile/club-badge";
import { Modal } from "@/components/ui/modal";
import { ApiError } from "@/lib/api";
import { errorMessage } from "@/lib/auth";
import {
  CONTACT_MAX,
  DESCRIPTION_MAX,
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
  updateClub,
  type ClubDetail,
  type ClubMember,
  type JoinRequest,
} from "@/lib/clubs";
import { CATEGORY, KIND, studyYearLabel } from "@/lib/display";
import { clearSession } from "@/lib/session";
import { useSession } from "@/lib/use-session";

type Load = { status: "loading" } | { status: "missing"; message: string } | { status: "ready"; club: ClubDetail };
type Confirm = { title: string; text: string; button: string; danger?: boolean; run: () => Promise<unknown>; done: string };

const card = "rounded-[18px] bg-white shadow-[0_1px_2px_rgba(59,47,38,.06),0_6px_18px_rgba(59,47,38,.06)]";
const btn =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold whitespace-nowrap outline-none focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-60";
const outline = `${btn} border border-[#E7DCC8] bg-white hover:bg-background`;
const primary = `${btn} bg-primary text-primary-foreground hover:bg-primary/85`;

// Club or project team page (WBS-9.2, 10.2, 11.2; wireframe M-14, M-15).
// Everyone sees the profile, upcoming events and members. A student can follow
// and ask to join; a member can leave; the Captain and Managers also see join
// requests, can edit the description and manage members.
export function ClubPage({ id }: { id: number }) {
  const { session } = useSession();
  const token = session?.token ?? "";
  const viewer = session?.user;

  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [tab, setTab] = useState<"posts" | "events">("posts");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [editing, setEditing] = useState(false);

  const fail = useCallback((err: unknown) => {
    if (err instanceof ApiError && err.status === 401) clearSession();
    else setNotice({ ok: false, text: errorMessage(err) });
  }, []);

  const refresh = useCallback(async () => {
    if (!token) return;
    if (!Number.isInteger(id) || id <= 0) {
      setLoad({ status: "missing", message: "This club does not exist." });
      return;
    }
    try {
      const club = await getClub(token, id);
      setLoad({ status: "ready", club });
      const manages = club.my_role === "captain" || club.my_role === "manager";
      setRequests(manages ? await getJoinRequests(token, id) : []);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) setLoad({ status: "missing", message: "This club does not exist or is not approved yet." });
      else if (err instanceof ApiError && err.status === 401) clearSession();
      else setLoad({ status: "missing", message: errorMessage(err) });
    }
  }, [id, token]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading data when the page opens
    refresh();
  }, [refresh]);

  // Runs one action, shows what happened and loads the page again with the new state
  async function act(run: () => Promise<unknown>, done: string) {
    setBusy(true);
    setNotice(null);
    try {
      await run();
      await refresh(); // the message appears together with the new state
      setNotice({ ok: true, text: done });
    } catch (err) {
      fail(err);
    }
    setBusy(false);
  }

  if (load.status === "loading") return <p className="py-20 text-center text-muted-foreground">Loading club…</p>;
  if (load.status === "missing") return <p className="py-20 text-center text-muted-foreground">{load.message}</p>;

  const { club } = load;
  const role = club.my_role === "student" || club.my_role === "admin" ? null : club.my_role;
  const isMember = role !== null;
  const manages = role === "captain" || role === "manager";
  const isAdmin = club.my_role === "admin";
  const color = CATEGORY[club.category].color;

  function memberAction(action: MemberAction, member: ClubMember) {
    const first = member.name.split(" ")[0];
    const steps: Record<MemberAction, Confirm> = {
      "make-manager": {
        title: `Make ${first} a manager?`,
        text: "Managers can edit the club page, manage events and posts, approve join requests and remove members.",
        button: "Make manager",
        run: () => setMemberRole(token, club.id, member.user_id, "manager"),
        done: `${member.name} is now a manager.`,
      },
      "make-member": {
        title: `Make ${first} a regular member?`,
        text: "They will no longer be able to manage the club.",
        button: "Make member",
        run: () => setMemberRole(token, club.id, member.user_id, "member"),
        done: `${member.name} is now a member.`,
      },
      "make-captain": {
        title: `Hand over the captain role to ${first}?`,
        text: `${member.name} becomes the Captain and you become a regular member. Only the new Captain can undo this.`,
        button: "Hand over",
        danger: true,
        run: () => handOverCaptain(token, club.id, member.user_id),
        done: `${member.name} is the new Captain.`,
      },
      remove: {
        title: `Remove ${first} from the club?`,
        text: "They lose member access and their sign-ups for upcoming member-only events are cancelled. They can ask to join again.",
        button: "Remove",
        danger: true,
        run: () => removeMember(token, club.id, member.user_id),
        done: `${member.name} was removed from the club.`,
      },
    };
    setConfirm(steps[action]);
  }

  // Buttons in the header, by the viewer's place in the club (wireframe M-14)
  const followButton = isAdmin ? null : (
    <button
      type="button"
      disabled={busy}
      aria-pressed={club.is_following}
      onClick={() =>
        club.is_following
          ? act(() => unfollowClub(token, club.id), `You no longer follow ${club.name}.`)
          : act(() => followClub(token, club.id), `You now follow ${club.name}. Its posts will appear in your feed.`)
      }
      className={outline}
    >
      {club.is_following ? <Check className="size-4" aria-hidden /> : <UserPlus className="size-4" aria-hidden />}
      {club.is_following ? "Following" : "Follow"}
    </button>
  );
  let membershipButton = null;
  if (isAdmin) membershipButton = <span className={`${btn} bg-background text-muted-foreground`}>Administrator view</span>;
  else if (role === "captain") membershipButton = <span className={`${btn} bg-[#FBE9DF] text-accent`}>You are the captain</span>;
  else if (isMember) {
    membershipButton = (
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          setConfirm({
            title: `Leave ${club.name}?`,
            text: "You lose member access and your sign-ups for upcoming member-only events are cancelled. You can ask to join again later.",
            button: "Leave club",
            danger: true,
            run: () => leaveClub(token, club.id),
            done: `You left ${club.name}.`,
          })
        }
        className={outline}
      >
        Leave club
      </button>
    );
  } else if (club.has_pending_membership_request) {
    membershipButton = <span className={`${btn} border-2 border-dashed border-[#E7DCC8] text-muted-foreground`}>Request sent</span>;
  } else {
    membershipButton = (
      <button
        type="button"
        disabled={busy}
        onClick={() => act(() => requestToJoin(token, club.id), "Request sent. The captain or a manager will decide.")}
        className={primary}
      >
        Request to join
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <section className={`${card} relative overflow-hidden px-5 pb-6 sm:px-7`}>
        <div aria-hidden className="dot-band absolute inset-x-0 top-0 h-[92px]" style={{ ["--dot" as string]: color }} />
        <div className="relative flex flex-col gap-5 pt-10 md:flex-row md:items-end md:gap-7">
          <ClubBadge club={club} size={124} className="border-[6px] border-white text-[40px] shadow-[0_6px_18px_rgba(59,47,38,.12)]" />
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-[28px] leading-tight tracking-[-0.025em] break-words sm:text-[32px]">{club.name}</h1>
            <p className="mt-1 text-muted-foreground">
              {KIND[club.kind]}, {CATEGORY[club.category].label}, {club.member_count} {club.member_count === 1 ? "member" : "members"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {followButton}
            {membershipButton}
            {manages ? (
              <button type="button" onClick={() => setEditing(true)} className={outline}>
                <Pencil className="size-4" aria-hidden /> Edit club
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {notice ? (
        <p role={notice.ok ? "status" : "alert"} className={`rounded-xl px-4 py-3 text-sm font-semibold ${notice.ok ? "bg-[#E3EFEA] text-primary" : "bg-[#FBE9E7] text-destructive"}`}>
          {notice.text}
        </p>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0">
          <div role="tablist" aria-label="Club content" className="mb-4 flex gap-2">
            {(["posts", "events"] as const).map((name) => (
              <button
                key={name}
                type="button"
                role="tab"
                aria-selected={tab === name}
                onClick={() => setTab(name)}
                className={`h-10 rounded-full border px-4 text-sm font-bold outline-none focus-visible:ring-3 focus-visible:ring-ring/40 ${tab === name ? "border-foreground bg-foreground text-white" : "border-[#E7DCC8] bg-white hover:bg-background"}`}
              >
                {name === "posts" ? "Posts" : "Events"}
                {name === "events" ? <span className="ml-1.5 opacity-60">{club.upcoming_events.length}</span> : null}
              </button>
            ))}
          </div>
          <div role="tabpanel" aria-label={tab === "posts" ? "Posts" : "Events"}>
            {tab === "posts" ? (
              // Posts API (WBS-15.1, 17.1) is not in the backend yet
              <div className={`${card} relative overflow-hidden px-6 py-12 text-center`}>
                <div aria-hidden className="dot-band absolute inset-x-0 top-0 h-12" style={{ ["--dot" as string]: color, opacity: 0.25 }} />
                <p className="relative font-display text-lg tracking-[-0.02em]">Posts are coming soon</p>
                <p className="relative mt-1 text-sm text-muted-foreground">Club posts will appear here. Until then, check the upcoming events.</p>
              </div>
            ) : (
              <ClubEvents events={club.upcoming_events} past={club.past_events ?? []} />
            )}
          </div>
        </div>

        <aside className="flex flex-col gap-6">
          <section aria-labelledby="about" className={`${card} p-5`}>
            <h2 id="about" className="font-display text-[17px] tracking-[-0.02em]">About</h2>
            <p className="mt-2 text-[14.5px] leading-relaxed whitespace-pre-line">{club.description || <span className="text-muted-foreground">No description yet.</span>}</p>
            {club.contact_info ? (
              <p className="mt-3 text-[13.5px] text-muted-foreground">
                Contact: <b className="font-semibold text-foreground break-all">{club.contact_info}</b>
              </p>
            ) : null}
          </section>

          {manages ? (
            <section aria-labelledby="requests" className={`${card} border-2 border-[#E3C9A0] p-5`}>
              <h2 id="requests" className="flex items-baseline gap-2 font-display text-[17px] tracking-[-0.02em]">
                Join requests <span className="font-sans text-[13px] font-semibold tracking-normal text-muted-foreground">{requests.length} waiting</span>
              </h2>
              {requests.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No requests waiting.</p> : null}
              <ul className="mt-2">
                {requests.map((req) => (
                  <li key={req.id} className="flex flex-wrap items-center gap-3 border-t border-[#F0E8DA] py-2.5 first:border-t-0">
                    <Avatar name={req.user.name} photoUrl={req.user.photo_url} size={40} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14.5px] font-bold">{req.user.name}</p>
                      <p className="truncate text-[12.5px] text-muted-foreground">
                        {[req.user.department, studyYearLabel(req.user.study_year)].filter(Boolean).join(", ") || "Student"}
                      </p>
                    </div>
                    <div className="flex w-full gap-2 pl-[52px]">
                      <button type="button" disabled={busy} onClick={() => act(() => decideJoinRequest(token, club.id, req.id, "approve"), `${req.user.name} is now a member.`)} className={`${primary} h-9 px-3`}>
                        Approve
                      </button>
                      <button type="button" disabled={busy} onClick={() => act(() => decideJoinRequest(token, club.id, req.id, "reject"), `Request from ${req.user.name} rejected.`)} className={`${outline} h-9 px-3`}>
                        Reject
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <ClubMembers members={club.members} viewerRole={role} viewerId={viewer?.id ?? 0} onAction={memberAction} />
        </aside>
      </div>

      <Modal open={confirm !== null} onClose={() => setConfirm(null)} title={confirm?.title ?? ""}>
        {confirm ? (
          <>
            <p className="text-[14.5px] text-muted-foreground">{confirm.text}</p>
            <div className="mt-6 flex justify-end gap-2.5">
              <button type="button" onClick={() => setConfirm(null)} className={outline}>
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const step = confirm;
                  setConfirm(null);
                  await act(step.run, step.done);
                }}
                className={confirm.danger ? `${btn} bg-destructive text-white hover:bg-destructive/85` : primary}
              >
                {confirm.button}
              </button>
            </div>
          </>
        ) : null}
      </Modal>

      <Modal open={editing} onClose={() => setEditing(false)} title="Edit club">
        {editing ? (
          <EditClubForm
            club={club}
            onCancel={() => setEditing(false)}
            onSave={async (changes) => {
              await updateClub(token, club.id, changes);
              setEditing(false);
              setNotice({ ok: true, text: "Club page updated." });
              await refresh();
            }}
          />
        ) : null}
      </Modal>
    </div>
  );
}

// Captain and Managers edit the description and contact (FR-42). The logo comes with Cloudinary uploads later.
function EditClubForm({
  club,
  onCancel,
  onSave,
}: {
  club: ClubDetail;
  onCancel: () => void;
  onSave: (changes: { description: string | null; contact_info: string | null }) => Promise<void>;
}) {
  const [description, setDescription] = useState(club.description ?? "");
  const [contact, setContact] = useState(club.contact_info ?? "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (description.trim().length > DESCRIPTION_MAX) return setError(`The description can be at most ${DESCRIPTION_MAX} characters.`);
    if (contact.trim().length > CONTACT_MAX) return setError(`The contact can be at most ${CONTACT_MAX} characters.`);
    setSaving(true);
    setError("");
    try {
      await onSave({ description: description.trim() || null, contact_info: contact.trim() || null });
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  }

  const field = "rounded-[10px] border border-input bg-surface px-3 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/40";
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between">
          <label htmlFor="club-description" className="text-sm font-medium">
            Description
          </label>
          <span className="text-[12.5px] text-muted-foreground">
            {description.length}/{DESCRIPTION_MAX}
          </span>
        </div>
        <textarea id="club-description" rows={6} value={description} onChange={(e) => setDescription(e.target.value)} className={`${field} py-2.5`} placeholder="What does your club do?" />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="club-contact" className="text-sm font-medium">
          Contact
        </label>
        <input id="club-contact" value={contact} onChange={(e) => setContact(e.target.value)} className={`${field} h-12`} placeholder="e.g. club@itu.edu.tr" />
      </div>
      {error ? (
        <p role="alert" className="rounded-[10px] bg-[#FBE9E7] px-3.5 py-2.5 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div className="mt-2 flex justify-end gap-2.5">
        <button type="button" onClick={onCancel} className={outline}>
          Cancel
        </button>
        <button type="submit" disabled={saving} className={primary}>
          {saving ? "Saving…" : "Save changes"}
        </button>
      </div>
    </form>
  );
}
