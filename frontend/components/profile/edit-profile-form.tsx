"use client";

import { Camera } from "lucide-react";
import { useState } from "react";

import { Avatar } from "@/components/avatar";
import { FormCard, FormPage, InputField, SelectField } from "@/components/ui/form";
import { PhotoButtons, usePhotoChoice } from "@/components/ui/photo-choice";
import { Bone } from "@/components/ui/skeleton";
import { StateView } from "@/components/ui/states";
import { Switch } from "@/components/ui/switch";
import { ApiError } from "@/lib/api";
import type { User } from "@/lib/auth";
import { interestList, studyYearLabel } from "@/lib/display";
import {
  clubVisibilityFrom,
  DEPARTMENT_MAX,
  getMe,
  INTERESTS_MAX,
  NAME_MAX,
  STUDY_YEARS,
  updateMe,
  uploadProfilePhoto,
  type ProfileChanges,
} from "@/lib/profile";
import { endSession, saveSession, sessionToken } from "@/lib/session";
import { saveErrorMessage } from "@/lib/uploads";
import { useHere } from "@/lib/use-here";
import { useLeaveKey } from "@/lib/use-leave-key";
import { useRemoteData } from "@/lib/use-remote-data";
import { useReturnTo } from "@/lib/use-return-to";
import { useSession } from "@/lib/use-session";

// Edit your own profile (UC-04, FR-21): name, department, year, interests and photo.
export function EditProfileForm() {
  const { session } = useSession();
  const token = session?.token ?? "";
  const { state, retry } = useRemoteData(token ? "me" : null, () => getMe(token));
  const formKey = useLeaveKey();

  if (state.status !== "ready") {
    return (
      <StateView
        state={state}
        onRetry={retry}
        loadingLabel="Loading your profile"
        failedTitle="Could not load your profile"
        missingTitle="Your profile does not exist"
        skeleton={
          <div className="flex max-w-[720px] flex-col gap-6">
            <Bone className="h-8 w-40" />
            <Bone className="h-36 rounded-[18px]" />
            <Bone className="h-80 rounded-[18px]" />
          </div>
        }
      />
    );
  }
  // Back on this page after saving, the old profile is there until the new one has loaded: the form
  // then starts again from the new one, or it would save the old values over it
  return <ProfileForm key={`${formKey} ${JSON.stringify(state.data)}`} user={state.data} token={token} />;
}

type Errors = Partial<Record<"name" | "department" | "interests", string>>;

function ProfileForm({ user, token }: { user: User; token: string }) {
  const returnTo = useReturnTo();
  const here = useHere();
  const [name, setName] = useState(user.name);
  const [department, setDepartment] = useState(user.department ?? "");
  const [studyYear, setStudyYear] = useState(user.study_year === null ? "" : String(user.study_year));
  const [interests, setInterests] = useState(user.interests ?? "");
  const photo = usePhotoChoice("profile_photo", user.photo_url, (file) => uploadProfilePhoto(token, file));
  const [showClubs, setShowClubs] = useState(user.club_visibility !== "hidden");
  // With clubs hidden the roles switch is off and greyed out; it comes back on with the clubs
  const [showRoles, setShowRoles] = useState(user.club_visibility !== "clubs_only");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  function validate(): Errors {
    const next: Errors = {};
    if (!name.trim()) next.name = "Enter your full name";
    else if (name.trim().length > NAME_MAX) next.name = `Use at most ${NAME_MAX} characters`;
    if (department.trim().length > DEPARTMENT_MAX) next.department = `Use at most ${DEPARTMENT_MAX} characters`;
    if (interests.trim().length > INTERESTS_MAX) next.interests = `Use at most ${INTERESTS_MAX} characters`;
    return next;
  }

  // Only the fields that changed are sent to the backend
  async function save() {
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
    if (photo.removed) changes.remove_photo = true;
    const clubVisibility = clubVisibilityFrom(showClubs, showRoles);
    if (clubVisibility !== user.club_visibility) changes.club_visibility = clubVisibility;

    setSaving(true);
    try {
      const uploaded = await photo.upload();
      if (uploaded) {
        changes.photo_url = uploaded.url;
        changes.photo_public_id = uploaded.publicId;
      }
      if (Object.keys(changes).length > 0) {
        const saved = await updateMe(token, changes);
        // Not after a log out meanwhile: that would bring the old session back
        if (sessionToken() === token) saveSession({ token, user: saved });
      }
      if (here.current) returnTo("/profile");
    } catch (err) {
      setSaving(false);
      if (err instanceof ApiError && err.status === 401) endSession();
      else setFormError(saveErrorMessage(err));
    }
  }

  return (
    <FormPage
      title="Edit profile"
      intro="Other students see your name, photo, department, year and interests."
      cancelHref="/profile"
      saveLabel="Save changes"
      shortSaveLabel="Save"
      saving={saving}
      error={formError}
      onSubmit={save}
    >
      <FormCard>
        <div className="flex flex-wrap items-center gap-5">
          <Avatar name={name || user.name} photoUrl={photo.shown} size={96} className="shadow-raised" />
          <PhotoButtons
            choice={photo}
            icon={Camera}
            addLabel="Add photo"
            changeLabel="Change photo"
            removeLabel="Remove photo"
            hint="JPG, PNG or WebP, up to 10 MB."
            disabled={saving}
          />
        </div>
      </FormCard>

      <FormCard title="About you">
        <InputField
          label="Full name"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setErrors((current) => ({ ...current, name: undefined }));
          }}
          error={errors.name}
          autoComplete="name"
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_200px]">
          <InputField
            label="Department"
            value={department}
            onChange={(event) => setDepartment(event.target.value)}
            error={errors.department}
            placeholder="e.g. Computer Engineering"
          />
          <SelectField label="Year of study" value={studyYear} onChange={(event) => setStudyYear(event.target.value)}>
            <option value="">Not set</option>
            {STUDY_YEARS.map((year) => (
              <option key={year} value={year}>
                {studyYearLabel(year)}
              </option>
            ))}
          </SelectField>
        </div>
        <InputField
          label="Interests"
          value={interests}
          onChange={(event) => setInterests(event.target.value)}
          placeholder="e.g. Robotics, Photography, Volleyball"
          hint="Separate them with commas."
          error={errors.interests}
          count={{ now: interests.trim().length, max: INTERESTS_MAX }}
        />
        {interestList(interests).length > 0 ? (
          <ul aria-label="Interests preview" className="flex flex-wrap gap-2">
            {interestList(interests).map((item, index) => (
              <li key={`${item}-${index}`} className="max-w-full rounded-full border border-hairline px-3 py-1.5 text-[13.5px] font-semibold break-words">
                {item}
              </li>
            ))}
          </ul>
        ) : null}
      </FormCard>

      <FormCard title="Who can see my clubs">
        <label className="flex cursor-pointer items-center justify-between gap-4 text-[15px] font-semibold">
          Show my clubs on my profile
          <Switch checked={showClubs} onCheckedChange={setShowClubs} aria-describedby="club-visibility-help" />
        </label>
        <label className={`flex items-center justify-between gap-4 pl-5 text-[15px] font-semibold ${showClubs ? "cursor-pointer" : "cursor-not-allowed text-muted-foreground"}`}>
          Show my role in each club
          <Switch checked={showClubs && showRoles} onCheckedChange={setShowRoles} disabled={!showClubs} />
        </label>
        <p id="club-visibility-help" className="text-[13px] text-muted-foreground">
          Club member lists follow this too, but a Captain is always listed. Captains and Managers still see all their members.
        </p>
      </FormCard>
    </FormPage>
  );
}
