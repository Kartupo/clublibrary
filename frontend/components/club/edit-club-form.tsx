"use client";

import { Camera } from "lucide-react";
import { useState, type FormEvent } from "react";

import { ClubBadge } from "@/components/profile/club-badge";
import { InputField, TextAreaField } from "@/components/ui/form";
import { PhotoButtons, usePhotoChoice } from "@/components/ui/photo-choice";
import { Notice } from "@/components/ui/states";
import { ApiError } from "@/lib/api";
import { CONTACT_MAX, DESCRIPTION_MAX, updateClub, uploadClubLogo, type ClubChanges, type ClubDetail } from "@/lib/clubs";
import { endSession } from "@/lib/session";
import { buttons } from "@/lib/styles";
import { saveErrorMessage } from "@/lib/uploads";

// The Captain and Managers edit the logo, the description and the contact (FR-42)
export function EditClubForm({
  club,
  token,
  onBusy,
  onCancel,
  onSaved,
}: {
  club: ClubDetail;
  token: string;
  onBusy: (busy: boolean) => void; // the window must not close while the logo is on its way
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [description, setDescription] = useState(club.description ?? "");
  const [contact, setContact] = useState(club.contact_info ?? "");
  const logo = usePhotoChoice("club_logo", club.logo_url, (file) => uploadClubLogo(token, file));
  const [tried, setTried] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const descriptionError = description.trim().length > DESCRIPTION_MAX ? `At most ${DESCRIPTION_MAX} characters` : undefined;
  const contactError = contact.trim().length > CONTACT_MAX ? `At most ${CONTACT_MAX} characters` : undefined;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTried(true);
    if (saving || descriptionError || contactError) return;
    setSaving(true);
    onBusy(true);
    setError("");
    try {
      const changes: ClubChanges = { description: description.trim() || null, contact_info: contact.trim() || null };
      const uploaded = await logo.upload();
      if (uploaded) Object.assign(changes, { logo_url: uploaded.url, logo_public_id: uploaded.publicId });
      else if (logo.removed) changes.remove_logo = true;
      await updateClub(token, club.id, changes);
      onBusy(false);
      onSaved();
    } catch (err) {
      onBusy(false);
      setSaving(false);
      if (err instanceof ApiError && err.status === 401) endSession();
      else setError(saveErrorMessage(err));
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div className="flex items-center gap-4">
        <ClubBadge club={{ ...club, logo_url: logo.shown }} size={72} className="border border-hairline" />
        <PhotoButtons choice={logo} icon={Camera} addLabel="Add logo" changeLabel="Change logo" removeLabel="Remove" hint="JPG, PNG or WebP, up to 10 MB." disabled={saving} />
      </div>
      <TextAreaField
        label="Description"
        rows={6}
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        placeholder="What does your club do?"
        count={{ now: description.trim().length, max: DESCRIPTION_MAX }}
        error={tried ? descriptionError : undefined}
      />
      <InputField label="Contact" value={contact} onChange={(event) => setContact(event.target.value)} placeholder="e.g. club@itu.edu.tr" error={tried ? contactError : undefined} />
      <Notice feedback={error ? { ok: false, text: error } : null} />
      <div className="mt-2 flex justify-end gap-2.5">
        <button type="button" onClick={onCancel} disabled={saving} className={buttons.outline}>
          Cancel
        </button>
        <button type="submit" disabled={saving} className={buttons.primary}>
          {saving ? "Saving…" : "Save changes"}
        </button>
      </div>
    </form>
  );
}
