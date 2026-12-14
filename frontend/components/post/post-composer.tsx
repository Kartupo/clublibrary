"use client";

import { Film, Image as ImageIcon, Users, X } from "lucide-react";
import { useEffect, useId, useImperativeHandle, useRef, useState, type DragEvent, type FormEvent, type ReactNode, type Ref } from "react";

import { ClubBadge } from "@/components/profile/club-badge";
import { ConfirmDialog, type Question } from "@/components/ui/confirm-dialog";
import { SelectField, TextAreaField } from "@/components/ui/form";
import { barButton, PhoneBar } from "@/components/ui/phone-bar";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Bone } from "@/components/ui/skeleton";
import { EmptyState, Notice, StateView } from "@/components/ui/states";
import { ApiError, unexpectedAnswer } from "@/lib/api";
import { canManage, getMyClubRole } from "@/lib/clubs";
import { leaveMessage } from "@/lib/left-message";
import { postClock, postPublished, rememberPosts } from "@/lib/post-store";
import { createPost, getPost, POST_BODY_MAX, POST_MEDIA_MAX, updatePost, type MediaInput, type MediaKind } from "@/lib/posts";
import { getMyClubs, type ClubCard } from "@/lib/profile";
import { endSession } from "@/lib/session";
import { buttons, focusRing } from "@/lib/styles";
import { FILE_RULES, fileProblem, sendErrorMessage, uploadFile } from "@/lib/uploads";
import { useHere } from "@/lib/use-here";
import { useMediaQuery } from "@/lib/use-media-query";
import { useRemoteData } from "@/lib/use-remote-data";
import { useSession } from "@/lib/use-session";
import { cn } from "@/lib/utils";

// A photo or video of the post: `saved` once it is in media storage, before that only the `file`
type Entry = { key: string; kind: MediaKind; file: File | null; saved: MediaInput | null };

let lastKey = 0;
const newKey = () => `media-${++lastKey}`;

const ACCEPT = [...FILE_RULES.post_image.types, ...FILE_RULES.post_video.types];

// What was typed when the form was left by the browser's Back, so that a long text is not lost: it is
// there again when the form is opened again. Cancel asks, and then forgets it.
type Draft = { body: string; entries: Entry[]; clubId: number | null };
const drafts = new Map<string, Draft>();
const textKey = (key: string) => `clublibrary.draft ${key}`;

// The text is also kept for this browser tab: when the session ends while writing, the website is
// loaded again after the log in. The files cannot be kept that way.
function keepDraft(key: string, draft: Draft) {
  drafts.set(key, draft);
  try {
    sessionStorage.setItem(textKey(key), draft.body);
  } catch {
    // No room or not allowed: then only until the website is loaded again
  }
}
function dropDraft(key: string) {
  drafts.delete(key);
  try {
    sessionStorage.removeItem(textKey(key));
  } catch {
    // Nothing was kept either
  }
}
function findDraft(key: string): Partial<Draft> | undefined {
  const kept = drafts.get(key);
  if (kept) return kept;
  try {
    return { body: sessionStorage.getItem(textKey(key)) || undefined };
  } catch {
    return undefined;
  }
}

function sayPublished() {
  postPublished();
  leaveMessage("Your post is published.");
}

export type ComposerHandle = { mayClose: () => boolean };

type Places = {
  postId?: number; // left out: a new post
  clubId?: number; // the club to post as, when the form was opened on its page
  onClose: () => void;
  onSaved: () => void;
  handle?: Ref<ComposerHandle>; // for the window around it: whether Esc may close it
};

// New post, or a post to change (M-08, FR-63 to FR-66): text, photos and videos, or both, for a club
// the user is Captain or Manager of. The window or page around it gives it its size.
export function PostComposer(props: Places) {
  const { postId, clubId, onClose } = props;
  const { session } = useSession();
  const token = session?.token ?? "";
  const userId = session?.user.id ?? 0;
  const isNew = postId === undefined;
  const validId = isNew || (Number.isInteger(postId) && postId > 0);
  const { state, retry } = useRemoteData(token && validId ? `composer-${postId ?? "new"}` : null, async () => {
    if (isNew) {
      const { memberships } = await getMyClubs(token);
      return { clubs: memberships.filter(({ role }) => canManage(role)).map(({ club }) => club), body: "", media: [] as MediaInput[] };
    }
    const post = await getPost(token, postId);
    // Without the storage names, saving would delete the files of the post (FR-66)
    const media = [...post.media].sort((a, b) => a.position - b.position).map(({ media_type, url, public_id }) => (public_id === undefined ? unexpectedAnswer() : { media_type, url, public_id }));
    return { clubs: canManage(await getMyClubRole(token, post.club_id)) ? [post.club] : [], body: post.body ?? "", media };
  });
  // The form keeps what was loaded first: loading again behind it must not change what is typed
  const [loaded, setLoaded] = useState(state.status === "ready" ? state.data : null);
  if (!loaded && state.status === "ready") setLoaded(state.data);

  if (loaded && loaded.clubs.length > 0) {
    return <Form {...props} clubs={loaded.clubs} initial={loaded} token={token} userId={userId} wanted={clubId} />;
  }
  return (
    <>
      <Top title={isNew ? "New post" : "Edit post"} onClose={onClose} />
      <div className="min-h-0 flex-auto overflow-y-auto p-4 lg:p-6 lg:pt-0">
        {loaded ? (
          <EmptyState
            icon={Users}
            title={isNew ? "You do not manage a club yet" : "You cannot do this"}
            message={isNew ? "Only the Captain and Managers of a club can post." : "Only the Captain and Managers of the club can edit this post."}
          />
        ) : (
          <StateView
            state={validId ? state : { status: "error", reason: "not_found", message: "" }}
            onRetry={retry}
            loadingLabel="Loading the form"
            failedTitle="Could not load the form"
            missingTitle="This post does not exist or was deleted"
            skeleton={
              <div className="flex flex-col gap-4">
                <Bone className="h-12" />
                <Bone className="h-32" />
                <Bone className="h-28" />
              </div>
            }
          />
        )}
      </div>
    </>
  );
}

// The title with an X. On phones it is a bar, with the button that sends the form at its end.
function Top({ title, onClose, closing = true, end }: { title: string; onClose: () => void; closing?: boolean; end?: ReactNode }) {
  const wide = useMediaQuery("(min-width: 1024px)");
  const close = (
    <button type="button" aria-label="Cancel" aria-disabled={!closing || undefined} onClick={() => closing && onClose()} className={cn(barButton, "hover:bg-background aria-disabled:opacity-60")}>
      <X className="size-5" aria-hidden />
    </button>
  );
  if (!wide) return <PhoneBar title={title} start={close} end={end} />;
  return (
    <div className="flex items-center justify-between gap-3 py-4 pr-4 pl-6">
      <h1 className="font-display text-[20px] leading-tight tracking-[-0.02em]">{title}</h1>
      {close}
    </div>
  );
}

function Form({
  postId,
  clubs,
  initial,
  wanted,
  token,
  userId,
  handle,
  onClose,
  onSaved,
}: Places & { clubs: ClubCard[]; initial: { body: string; media: MediaInput[] }; wanted?: number; token: string; userId: number }) {
  const isNew = postId === undefined;
  const wide = useMediaQuery("(min-width: 1024px)");
  const here = useHere();
  const draftKey = `${userId} ${postId ?? "new"}`;
  const [draft] = useState(() => findDraft(draftKey));
  const [body, setBody] = useState(draft?.body ?? initial.body);
  const [entries, setEntries] = useState<Entry[]>(() => draft?.entries ?? initial.media.map((saved) => ({ key: newKey(), kind: saved.media_type, file: null, saved })));
  const [clubId, setClubId] = useState<number | null>(() => {
    const ask = clubs.find((club) => club.id === (wanted ?? draft?.clubId));
    return ask?.id ?? (clubs.length === 1 ? clubs[0].id : null);
  });
  const [errors, setErrors] = useState<{ club?: string; body?: string; media?: string }>({});
  const [formError, setFormError] = useState("");
  const [sending, setSending] = useState(false);
  const [upload, setUpload] = useState<{ key: string; fraction: number; failed?: boolean } | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const changed = body.trim() !== initial.body.trim() || entries.length !== initial.media.length || entries.some((entry, index) => entry.saved?.url !== initial.media[index]?.url);

  // The button that had the focus went with the grey shapes of the loading form. Not into a field on
  // phones: that would open the keyboard.
  useEffect(() => {
    if (document.activeElement !== document.body) return;
    if (window.matchMedia("(min-width: 1024px)").matches) form.current?.querySelector<HTMLElement>("select, textarea")?.focus();
    else form.current?.focus();
  }, []);

  // Left without an answer to "Discard": the browser's Back, or a link
  const finished = useRef(false);
  const published = useRef(false);
  const posting = useRef(false); // the last request is out: the post may exist already
  const latest = useRef({ body, entries, clubId, changed });
  useEffect(() => {
    latest.current = { body, entries, clubId, changed };
  });
  useEffect(() => {
    finished.current = false;
    return () => {
      const { changed: worth, ...now } = latest.current;
      if (worth && !finished.current && !posting.current) keepDraft(draftKey, now);
      else dropDraft(draftKey);
      // Said once this form is gone: by then the browser has put the page behind it in its old place,
      // and the page can go to its top, where the message and the new post are
      if (published.current) sayPublished();
      published.current = false;
    };
  }, [draftKey]);
  // Closing the tab or loading the page again cannot be answered by a question of ours
  useEffect(() => {
    if (!changed && !sending) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changed, sending]);

  function leave() {
    finished.current = true;
    onClose();
  }
  function cancel() {
    if (sending) return;
    if (!changed) return leave();
    setQuestion({
      title: isNew ? "Discard this post?" : "Discard your changes?",
      text: isNew ? "What you wrote and the files you added are not kept." : "The post stays as it was.",
      button: "Discard",
      danger: true,
      action: async () => {},
      onDone: leave,
    });
  }
  useImperativeHandle(handle, () => ({
    mayClose: () => {
      if (changed || sending) cancel();
      return !changed && !sending;
    },
  }));

  function add(files: File[]) {
    const problems: string[] = [];
    const good: Entry[] = [];
    for (const file of files) {
      const kind: MediaKind = file.type.startsWith("video/") ? "video" : "image";
      const problem = fileProblem(kind === "video" ? "post_video" : "post_image", file);
      if (problem) problems.push(files.length > 1 ? `${file.name}: ${problem}` : problem);
      else good.push({ key: newKey(), kind, file, saved: null });
    }
    const room = Math.max(0, POST_MEDIA_MAX - entries.length);
    const left = good.length - room;
    if (left > 0) problems.push(`A post holds at most ${POST_MEDIA_MAX} photos and videos: ${left} ${left === 1 ? "was" : "were"} not added.`);
    setEntries((current) => [...current, ...good.slice(0, room)]);
    setErrors((current) => ({ ...current, body: good.length > 0 ? undefined : current.body, media: problems.join("\n") || undefined }));
  }

  // Sends what is not in media storage yet, one file after the other (FR-65). A file that went up is
  // not sent a second time when publishing is tried again.
  async function uploadAll(): Promise<MediaInput[]> {
    const media: MediaInput[] = [];
    for (const { key, kind, file, saved } of entries) {
      if (saved || !file) {
        if (saved) media.push(saved);
        continue;
      }
      setUpload({ key, fraction: 0 });
      try {
        const sent = await uploadFile(token, kind === "video" ? "post_video" : "post_image", file, (fraction) => setUpload({ key, fraction }));
        const item: MediaInput = { media_type: kind, url: sent.url, public_id: sent.publicId, format: sent.format, file_size: sent.bytes };
        media.push(item);
        setEntries((current) => current.map((entry) => (entry.key === key ? { ...entry, saved: item } : entry)));
        setUpload(null);
      } catch (err) {
        setUpload({ key, fraction: 0, failed: true });
        throw err;
      }
      if (!here.current) break; // the user left: nothing is published behind their back
    }
    return media;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    const next = {
      club: clubId === null ? "Choose the club to post as" : undefined,
      body:
        body.trim().length > POST_BODY_MAX
          ? `A post can be at most ${POST_BODY_MAX} characters`
          : !body.trim() && entries.length === 0
            ? "Write something or add a photo or video"
            : undefined,
    };
    setErrors(next);
    setFormError("");
    if (clubId === null || next.body) {
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }

    setSending(true);
    try {
      const media = await uploadAll();
      if (!here.current) {
        setSending(false);
        sayNotSent("you left while the files were being sent");
        return;
      }
      posting.current = true;
      const input = { body: body.trim() || null, media };
      const post = isNew ? await createPost(token, clubId, input) : await updatePost(token, postId, input);
      rememberPosts(userId, [post], postClock());
      finished.current = true;
      if (!here.current) {
        if (isNew) sayPublished(); // the user did not wait for the answer
        return;
      }
      published.current = isNew;
      onSaved();
    } catch (err) {
      setSending(false);
      // Not kept when the user left, because the post might have been published
      if (!here.current && posting.current) keepDraft(draftKey, latest.current);
      posting.current = false;
      if (err instanceof ApiError && err.status === 401) endSession();
      else if (here.current) setFormError(sendErrorMessage(err));
      else sayNotSent(sendErrorMessage(err).replace(/\.$/, ""));
    }
  }
  // For the page the user went to without waiting
  function sayNotSent(why: string) {
    leaveMessage(isNew ? `Your post is not published: ${why}. It is still there when you open New post.` : `Your changes are not saved: ${why}. They are still there when you open Edit post.`, false);
  }

  // Publish is always in view, so the reason it failed must be too
  const reason = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!formError) return;
    reason.current?.focus();
    reason.current?.scrollIntoView({ block: "nearest" });
  }, [formError]);

  // A tile goes with the button on it that was pressed
  const addButton = useRef<HTMLButtonElement>(null);
  const removed = useRef(false);
  useEffect(() => {
    if (removed.current) addButton.current?.focus();
    removed.current = false;
  }, [entries]);

  const full = entries.length >= POST_MEDIA_MAX;
  const club = clubs.find((one) => one.id === clubId);
  const send = (
    <button type="submit" disabled={sending} className={buttons.primary}>
      {sending ? (isNew ? "Publishing…" : "Saving…") : isNew ? "Publish" : wide ? "Save changes" : "Save"}
    </button>
  );
  return (
    <form ref={form} tabIndex={-1} onSubmit={submit} noValidate aria-label={isNew ? "New post" : "Edit post"} className="flex min-h-0 flex-auto flex-col outline-none">
      <Top title={isNew ? "New post" : "Edit post"} onClose={cancel} closing={!sending} end={send} />
      <div className="relative flex min-h-0 flex-auto flex-col gap-5 overflow-y-auto overscroll-contain p-4 lg:px-6 lg:pt-1 lg:pb-5">
        <div ref={reason} tabIndex={-1} className="outline-none empty:hidden">
          {formError ? <Notice feedback={{ ok: false, text: formError }} /> : null}
        </div>
        {/* Locked while it is sent: what is typed then would not be in it */}
        <fieldset disabled={sending} className="contents">
          <Part title="The post">
            {isNew && clubs.length > 1 ? (
              <SelectField
                label="Posting as"
                value={clubId ?? ""}
                onChange={(change) => {
                  setClubId(Number(change.target.value) || null);
                  setErrors((current) => ({ ...current, club: undefined }));
                }}
                error={errors.club}
              >
                <option value="">Choose a club</option>
                {clubs.map((one) => (
                  <option key={one.id} value={one.id}>
                    {one.name}
                  </option>
                ))}
              </SelectField>
            ) : club ? (
              <p className="flex items-center gap-2.5 text-[15px] text-muted-foreground">
                <ClubBadge club={club} size={36} />
                <span className="min-w-0 truncate">
                  Posting as <b className="text-foreground">{club.name}</b>
                </span>
              </p>
            ) : null}
            <TextAreaField
              label="Text"
              value={body}
              rows={6}
              onChange={(change) => {
                setBody(change.target.value);
                setErrors((current) => ({ ...current, body: undefined }));
              }}
              placeholder="Share news, photos or videos with your members and followers"
              error={errors.body}
              count={{ now: body.trim().length, max: POST_BODY_MAX }}
            />
          </Part>
          <Part title="Photos and videos" note={`${entries.length}/${POST_MEDIA_MAX}`}>
            {entries.length > 0 ? (
              <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                {entries.map((entry, index) => (
                  <MediaTile
                    key={entry.key}
                    entry={entry}
                    number={index + 1}
                    progress={upload?.key === entry.key && !upload.failed ? upload.fraction : null}
                    failed={upload?.key === entry.key && Boolean(upload.failed)}
                    locked={sending}
                    onRemove={() => {
                      removed.current = true;
                      setEntries((current) => current.filter((one) => one.key !== entry.key));
                      setErrors((current) => ({ ...current, media: undefined }));
                    }}
                  />
                ))}
              </ul>
            ) : null}
            <DropPlace button={addButton} full={full} locked={sending} error={errors.media} onAdd={add} />
          </Part>
        </fieldset>
      </div>
      {wide ? (
        <div className="flex justify-end gap-2.5 border-t border-hairline px-6 py-3.5">
          <button type="button" onClick={cancel} disabled={sending} className={buttons.outline}>
            Cancel
          </button>
          {send}
        </div>
      ) : null}
      <ConfirmDialog question={question} onClose={() => setQuestion(null)} />
    </form>
  );
}

// One topic: a white card with its title above it on phones, as in every form; in the white window of
// a computer only the fields
function Part({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <div className={cn("mb-2.5 flex items-baseline justify-between gap-3", !note && "lg:hidden")}>
        <h2 className="font-display text-[17px] tracking-[-0.02em] lg:font-sans lg:text-sm lg:font-medium lg:tracking-normal">{title}</h2>
        {note ? <span className="text-[13px] font-semibold text-muted-foreground">{note}</span> : null}
      </div>
      <div className="flex flex-col gap-4 max-lg:rounded-[18px] max-lg:bg-card max-lg:p-4 max-lg:shadow-card">{children}</div>
    </section>
  );
}

// Files can be dropped here, or chosen with the button
function DropPlace({ button, full, locked, error, onAdd }: { button: Ref<HTMLButtonElement>; full: boolean; locked: boolean; error?: string; onAdd: (files: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const helpId = useId();
  const [over, setOver] = useState(false);
  const off = full || locked;
  const drag = (event: DragEvent) => {
    event.preventDefault(); // else the browser opens the file in place of the website
    setOver(!off && event.type !== "dragleave");
  };
  return (
    <div
      onDragEnter={drag}
      onDragOver={drag}
      onDragLeave={drag}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        if (!off) onAdd([...event.dataTransfer.files]);
      }}
      className={cn("flex flex-col items-center gap-2 rounded-[14px] border-2 border-dashed border-sand p-3.5 text-center lg:p-5", over && "border-primary bg-success-wash")}
    >
      <p className="text-sm font-bold max-lg:hidden">{full ? "The post is full" : "Drop photos or videos here"}</p>
      <input
        ref={input}
        type="file"
        multiple
        accept={ACCEPT.join(",")}
        tabIndex={-1}
        aria-hidden
        className="hidden"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = ""; // lets the same file be chosen again
          if (files.length > 0) onAdd(files);
        }}
      />
      <button ref={button} type="button" onClick={() => input.current?.click()} disabled={off} aria-describedby={helpId} className={buttons.outline}>
        <ImageIcon className="size-4" aria-hidden /> {full ? `You added the most (${POST_MEDIA_MAX})` : "Add photos or videos"}
      </button>
      <p id={helpId} className="text-[13px] text-muted-foreground">
        Photos: JPEG, PNG or WebP up to 10 MB. Videos: MP4 or MOV up to 50 MB.
      </p>
      {error ? (
        <p role="alert" className="text-[13px] break-words whitespace-pre-line text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function MediaTile({ entry, number, progress, failed, locked, onRemove }: { entry: Entry; number: number; progress: number | null; failed: boolean; locked: boolean; onRemove: () => void }) {
  const { file, saved, kind } = entry;
  const [preview, setPreview] = useState<string | null>(null);
  // The address lives as long as the tile is shown; made here, so it is made again after a visit elsewhere
  useEffect(() => {
    if (!file || kind === "video") return;
    const url = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address belongs to this effect, which also frees it
    setPreview(url);
    return () => {
      setPreview(null);
      URL.revokeObjectURL(url);
    };
  }, [file, kind]);
  const label = `${kind === "image" ? "Photo" : "Video"} ${number}`;
  const picture = preview ?? (kind === "image" ? saved?.url : null);

  return (
    <li className="min-w-0">
      <div className={cn("relative aspect-square overflow-hidden rounded-xl bg-wash", failed && "ring-2 ring-destructive")}>
        {picture ? (
          // eslint-disable-next-line @next/next/no-img-element -- a file of the user, or already resized by Cloudinary
          <img src={picture} alt={label} className="size-full object-cover" />
        ) : (
          <span role="img" aria-label={label} className="grid size-full place-items-center bg-[#0F2A28] text-white">
            {kind === "video" ? <Film className="size-7" aria-hidden /> : null}
          </span>
        )}
        {locked ? null : (
          <button
            type="button"
            aria-label={`Remove ${label.toLowerCase()}`}
            onClick={onRemove}
            className={cn("absolute top-1.5 right-1.5 grid size-8 cursor-pointer place-items-center rounded-full bg-card shadow-raised after:absolute after:-inset-1.5 hover:bg-background", focusRing)}
          >
            <X className="size-4" aria-hidden />
          </button>
        )}
        {progress !== null ? (
          <div className="absolute inset-x-0 bottom-0 bg-white/95 px-2 py-1.5">
            <ProgressBar fraction={progress} label={`Uploading ${label.toLowerCase()}`} />
          </div>
        ) : null}
      </div>
      {failed ? <p className="mt-1 text-xs text-destructive">Upload failed</p> : file ? <p className="mt-1 truncate text-xs text-muted-foreground">{file.name}</p> : null}
    </li>
  );
}
