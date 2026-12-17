"use client";

import { Camera, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";

import { Avatar } from "@/components/avatar";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { TextField } from "@/components/ui/text-field";
import { ApiError } from "@/lib/api";
import { errorMessage, type User } from "@/lib/auth";
import { interestList, studyYearLabel } from "@/lib/display";
import {
  clubVisibilityFrom,
  DEPARTMENT_MAX,
  getMe,
  INTERESTS_MAX,
  NAME_MAX,
  PHOTO_MAX_BYTES,
  PHOTO_TYPES,
  STUDY_YEARS,
  updateMe,
  uploadProfilePhoto,
  type ProfileChanges,
} from "@/lib/profile";
import { clearSession, saveSession } from "@/lib/session";
import { useSession } from "@/lib/use-session";

type Errors = Partial<Record<"name" | "department" | "interests" | "photo", string>>;

// Edit your own profile (UC-04, FR-21): name, department, year, interests and photo.
// Only the fields that changed are sent to the backend.
export function EditProfileForm() {
  const router = useRouter();
  const { session } = useSession();
  const token = session?.token ?? "";
  const fileInput = useRef<HTMLInputElement>(null);

  const [user, setUser] = useState<User | null>(null);
  const [loadError, setLoadError] = useState("");
  const [name, setName] = useState("");
  const [department, setDepartment] = useState("");
  const [studyYear, setStudyYear] = useState("");
  const [interests, setInterests] = useState("");
  const [newPhoto, setNewPhoto] = useState<{ file: File; preview: string } | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [showClubs, setShowClubs] = useState(true);
  const [showRoles, setShowRoles] = useState(true);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!token) return;
    getMe(token)
      .then((me) => {
        setUser(me);
        setName(me.name);
        setDepartment(me.department ?? "");
        setStudyYear(me.study_year === null ? "" : String(me.study_year));
        setInterests(me.interests ?? "");
        setShowClubs(me.club_visibility !== "hidden");
        // With clubs hidden the roles switch is off and greyed out; it comes back on with the clubs
        setShowRoles(me.club_visibility !== "clubs_only");
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) clearSession();
        else setLoadError(errorMessage(err));
      });
  }, [token]);

  // Free the preview image when it is replaced or the page closes
  useEffect(() => () => {
    if (newPhoto) URL.revokeObjectURL(newPhoto.preview);
  }, [newPhoto]);

  if (loadError) return <p className="py-20 text-center text-destructive">{loadError}</p>;
  if (!user) return <p className="py-20 text-center text-muted-foreground">Loading your profile…</p>;

  const shownPhoto = newPhoto ? newPhoto.preview : removePhoto ? null : user.photo_url;

  function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // lets the same file be chosen again
    if (!file) return;
    if (!PHOTO_TYPES.includes(file.type)) {
      setErrors((e) => ({ ...e, photo: "Use a JPG, PNG or WebP image." }));
      return;
    }
    if (file.size > PHOTO_MAX_BYTES) {
      setErrors((e) => ({ ...e, photo: "The photo must be 10 MB or smaller." }));
      return;
    }
    setErrors((e) => ({ ...e, photo: undefined }));
    setNewPhoto({ file, preview: URL.createObjectURL(file) });
    setRemovePhoto(false);
  }

  function validate(): Errors {
    const next: Errors = {};
    if (!name.trim()) next.name = "Enter your full name";
    else if (name.trim().length > NAME_MAX) next.name = `Use at most ${NAME_MAX} characters`;
    if (department.trim().length > DEPARTMENT_MAX) next.department = `Use at most ${DEPARTMENT_MAX} characters`;
    if (interests.trim().length > INTERESTS_MAX) next.interests = `Use at most ${INTERESTS_MAX} characters`;
    return next;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    const next = validate();
    setErrors(next);
    setFormError("");
    if (Object.keys(next).length > 0) return;

    const changes: ProfileChanges = {};
    if (name.trim() !== user.name) changes.name = name.trim();
    if ((department.trim() || null) !== user.department) changes.department = department.trim() || null;
    const year = studyYear === "" ? null : Number(studyYear);
    if (year !== user.study_year) changes.study_year = year;
    // Tidy the commas: "a,b ,, c" becomes "a, b, c"
    const cleanInterests = interestList(interests).join(", ") || null;
    if (cleanInterests !== user.interests) changes.interests = cleanInterests;
    if (removePhoto && user.photo_url) changes.remove_photo = true;
    const clubVisibility = clubVisibilityFrom(showClubs, showRoles);
    if (clubVisibility !== user.club_visibility) changes.club_visibility = clubVisibility;

    setSaving(true);
    try {
      if (newPhoto) {
        const uploaded = await uploadProfilePhoto(token, newPhoto.file);
        changes.photo_url = uploaded.url;
        changes.photo_public_id = uploaded.publicId;
      }
      if (Object.keys(changes).length > 0) {
        const saved = await updateMe(token, changes);
        saveSession({ token, user: saved });
      }
      router.push("/profile");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearSession();
        return;
      }
      setFormError(
        err instanceof ApiError && err.status === 503
          ? "Photo uploads are not available right now. Save without a new photo, or try again later."
          : errorMessage(err),
      );
      setSaving(false);
    }
  }

  const select =
    "h-12 rounded-[10px] border border-input bg-surface px-3 text-base text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/40";

  return (
    <div className="mx-auto max-w-[760px]">
      <h1 className="font-display text-[28px] tracking-[-0.02em]">Edit profile</h1>
      <p className="mt-1 text-muted-foreground">Other students see your name, photo, department, year and interests.</p>

      <form onSubmit={handleSubmit} noValidate className="mt-6 flex flex-col gap-6 rounded-[18px] bg-white p-5 shadow-[0_1px_2px_rgba(59,47,38,.06),0_6px_18px_rgba(59,47,38,.06)] sm:p-7">
        <fieldset className="flex flex-wrap items-center gap-5">
          <legend className="sr-only">Profile photo</legend>
          <Avatar name={name || user.name} photoUrl={shownPhoto} size={104} className="border-4 border-white shadow-[0_6px_18px_rgba(59,47,38,.12)]" />
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap gap-2">
              <input ref={fileInput} type="file" accept={PHOTO_TYPES.join(",")} onChange={choosePhoto} className="sr-only" id="photo" aria-describedby="photo-help" />
              <Button type="button" variant="outline" onClick={() => fileInput.current?.click()} className="h-10 gap-2 rounded-xl px-4 font-bold">
                <Camera aria-hidden /> {shownPhoto ? "Change photo" : "Add photo"}
              </Button>
              {shownPhoto ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setNewPhoto(null);
                    setRemovePhoto(true);
                  }}
                  className="h-10 gap-2 rounded-xl px-4 font-bold text-muted-foreground"
                >
                  <Trash2 aria-hidden /> Remove
                </Button>
              ) : null}
            </div>
            <p id="photo-help" className={`text-[13px] ${errors.photo ? "text-destructive" : "text-muted-foreground"}`}>
              {errors.photo ?? "JPG, PNG or WebP, up to 10 MB."}
            </p>
          </div>
        </fieldset>

        <TextField
          id="name"
          label="Full name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setErrors((current) => ({ ...current, name: undefined }));
          }}
          error={errors.name}
          autoComplete="name"
        />

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-[1fr_200px]">
          <TextField
            id="department"
            label="Department"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            error={errors.department}
            placeholder="e.g. Computer Engineering"
          />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="study-year" className="text-sm font-medium">
              Year of study
            </label>
            <select id="study-year" value={studyYear} onChange={(e) => setStudyYear(e.target.value)} className={select}>
              <option value="">Not set</option>
              {STUDY_YEARS.map((year) => (
                <option key={year} value={year}>
                  {studyYearLabel(year)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between">
            <label htmlFor="interests" className="text-sm font-medium">
              Interests
            </label>
            <span className={`text-[12.5px] ${interests.length > INTERESTS_MAX ? "text-destructive" : "text-muted-foreground"}`}>
              {interests.length}/{INTERESTS_MAX}
            </span>
          </div>
          <input
            id="interests"
            value={interests}
            onChange={(e) => setInterests(e.target.value)}
            placeholder="e.g. Robotics, Photography, Volleyball"
            aria-describedby="interests-help"
            aria-invalid={errors.interests ? true : undefined}
            className={`h-12 rounded-[10px] border bg-surface px-3 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/40 ${errors.interests ? "border-destructive" : "border-input"}`}
          />
          <p id="interests-help" className={`text-[13px] ${errors.interests ? "text-destructive" : "text-muted-foreground"}`}>
            {errors.interests ?? "Separate them with commas."}
          </p>
          {interestList(interests).length > 0 ? (
            <ul aria-label="Interests preview" className="mt-1 flex flex-wrap gap-2">
              {interestList(interests).map((item, index) => (
                <li key={`${item}-${index}`} className="rounded-full border border-[#E7DCC8] px-3 py-1.5 text-[13.5px] font-semibold">
                  {item}
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <fieldset className="flex flex-col gap-4 border-t border-[#F0E8DA] pt-5" aria-describedby="club-visibility-help">
          <legend className="float-left mb-1 w-full text-[17px] font-bold">Who can see my clubs</legend>
          <label className="flex cursor-pointer items-center justify-between gap-4 text-[15px] font-semibold">
            Show my clubs on my profile
            <Switch checked={showClubs} onCheckedChange={setShowClubs} />
          </label>
          <label className={`flex items-center justify-between gap-4 pl-5 text-[15px] font-semibold ${showClubs ? "cursor-pointer" : "cursor-not-allowed text-muted-foreground"}`}>
            Show my role in each club
            <Switch checked={showClubs && showRoles} onCheckedChange={setShowRoles} disabled={!showClubs} />
          </label>
          <p id="club-visibility-help" className="text-[13px] text-muted-foreground">
            This only affects your profile. Club pages still list their members.
          </p>
        </fieldset>

        {formError ? (
          <p role="alert" className="rounded-[10px] bg-[#FBE9E7] px-3.5 py-2.5 text-sm text-destructive">
            {formError}
          </p>
        ) : null}

        <div className="flex flex-wrap justify-end gap-3 border-t border-[#F0E8DA] pt-5">
          <Link href="/profile" className="inline-flex h-11 items-center rounded-xl border border-[#E7DCC8] px-5 font-bold outline-none hover:bg-[#F5F3EF] focus-visible:ring-3 focus-visible:ring-ring/40">
            Cancel
          </Link>
          <Button type="submit" disabled={saving} className="h-11 rounded-xl px-6 text-[15px] font-bold">
            {saving ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </form>
    </div>
  );
}
