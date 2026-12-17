"use client";

import { FileText, Paperclip, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { FormCard, FormPage, InputField, SelectField, TextAreaField } from "@/components/ui/form";
import { barButton } from "@/components/ui/phone-bar";
import { ProgressBar } from "@/components/ui/progress-bar";
import { ApiError, errorMessage } from "@/lib/api";
import { CLUB_NAME_MAX, createClubRequest } from "@/lib/club-requests";
import { CONTACT_MAX, DESCRIPTION_MAX } from "@/lib/clubs";
import { CATEGORIES, KINDS } from "@/lib/discover";
import { categoryOf, KIND } from "@/lib/display";
import { leaveMessage } from "@/lib/left-message";
import type { ClubCategory, ClubKind } from "@/lib/profile";
import { endSession } from "@/lib/session";
import { buttons, row } from "@/lib/styles";
import { FILE_RULES, fileProblem, megabytes, sendErrorMessage, uploadFile, type UploadedFile } from "@/lib/uploads";
import { useHere } from "@/lib/use-here";
import { useLeaveKey } from "@/lib/use-leave-key";
import { useReturnTo } from "@/lib/use-return-to";
import { useSession } from "@/lib/use-session";
import { cn } from "@/lib/utils";

type Errors = Partial<Record<"name" | "category" | "description" | "contact" | "proof", string>>;

// Request a club or project team (M-17, FR-23, FR-24). The proof goes privately to media storage;
// an administrator reviews the request, and the requester becomes the Captain once it is approved.
export function RequestClubForm() {
  return <RequestForm key={useLeaveKey()} />;
}

function RequestForm() {
  const returnTo = useReturnTo();
  const here = useHere();
  const { session } = useSession();
  const token = session?.token ?? "";
  const [kind, setKind] = useState<ClubKind>("club");
  const [name, setName] = useState("");
  const [category, setCategory] = useState<ClubCategory | "">("");
  const [description, setDescription] = useState("");
  const [contact, setContact] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState(0);
  // Already uploaded: another try, e.g. with another name, must not leave a second private copy
  const uploaded = useRef<{ file: File; result: UploadedFile } | null>(null);

  const clear = (field: keyof Errors) => setErrors((current) => ({ ...current, [field]: undefined }));

  function validate(): Errors {
    const next: Errors = {};
    if (!name.trim()) next.name = "Enter the club or team name";
    else if (name.trim().length > CLUB_NAME_MAX) next.name = `At most ${CLUB_NAME_MAX} characters`;
    if (!category) next.category = "Choose a category";
    if (description.trim().length > DESCRIPTION_MAX) next.description = `At most ${DESCRIPTION_MAX} characters`;
    if (contact.trim().length > CONTACT_MAX) next.contact = `At most ${CONTACT_MAX} characters`;
    if (!proof) next.proof = "Attach a proof: a PDF, JPEG or PNG of at most 10 MB";
    return next;
  }

  async function send() {
    const next = validate();
    setErrors(next);
    setFormError("");
    if (Object.keys(next).length > 0 || !proof || !category) return;

    setSending(true);
    try {
      if (uploaded.current?.file !== proof) {
        setProgress(0);
        uploaded.current = { file: proof, result: await uploadFile(token, "club_proof", proof, setProgress) };
      }
      // The user left while the file was on its way: nothing is asked for behind their back
      if (!here.current) {
        leaveMessage("Your club request is not sent, because you left while the proof was being sent.", false);
        return;
      }
      await createClubRequest(token, {
        name: name.trim(),
        kind,
        category,
        description: description.trim() || null,
        contact_info: contact.trim() || null,
        proof: uploaded.current.result,
      });
      leaveMessage("Request sent. An administrator will review it; you become the Captain once it is approved.");
      if (!here.current) return;
      returnTo("/clubs/requests");
    } catch (err) {
      setSending(false);
      if (err instanceof ApiError && err.status === 401) endSession();
      else if (err instanceof ApiError && err.status === 409) {
        setErrors({ name: errorMessage(err) }); // FR-24: an approved club has this name
        setFormError(errorMessage(err));
      } else setFormError(sendErrorMessage(err));
      if (!here.current && !(err instanceof ApiError && err.status === 401)) leaveMessage(`Your club request is not sent. ${sendErrorMessage(err)}`, false);
    }
  }

  return (
    <FormPage
      title="New club or team"
      intro="An administrator reviews each request. You become the Captain once it is approved."
      cancelHref="/clubs/requests"
      saveLabel="Send request"
      shortSaveLabel="Send"
      savingLabel="Sending…"
      saving={sending}
      error={formError}
      onSubmit={send}
    >
      <FormCard title="The club or team">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <SelectField label="Type" value={kind} onChange={(event) => setKind(event.target.value as ClubKind)}>
            {KINDS.map((value) => (
              <option key={value} value={value}>
                {KIND[value]}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Category"
            value={category}
            onChange={(event) => {
              setCategory(event.target.value as ClubCategory | "");
              clear("category");
            }}
            error={errors.category}
          >
            <option value="">Choose a category</option>
            {CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {categoryOf(value).label}
              </option>
            ))}
          </SelectField>
        </div>
        <InputField
          label="Name"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            clear("name");
          }}
          error={errors.name}
          count={name.trim().length > CLUB_NAME_MAX - 30 ? { now: name.trim().length, max: CLUB_NAME_MAX } : undefined}
        />
        <TextAreaField
          label="Description (optional)"
          value={description}
          onChange={(event) => {
            setDescription(event.target.value);
            clear("description");
          }}
          placeholder="What the club does and who can join"
          error={errors.description}
          count={{ now: description.trim().length, max: DESCRIPTION_MAX }}
        />
        <InputField
          label="Contact information (optional)"
          value={contact}
          onChange={(event) => {
            setContact(event.target.value);
            clear("contact");
          }}
          autoCapitalize="none"
          placeholder="e.g. club@itu.edu.tr"
          error={errors.contact}
        />
      </FormCard>

      <FormCard title="Proof">
        <ProofChoice
          file={proof}
          error={errors.proof}
          disabled={sending}
          onChange={(file) => {
            const problem = file ? fileProblem("club_proof", file) : null;
            setErrors((current) => ({ ...current, proof: problem ?? undefined }));
            setProof(problem ? null : file);
          }}
        />
        {sending && proof ? <ProgressBar fraction={progress} label={`Uploading ${proof.name}`} /> : null}
      </FormCard>
    </FormPage>
  );
}

// "Add proof", and once a file is chosen its name and size with an X in its place
function ProofChoice({ file, error, disabled, onChange }: { file: File | null; error?: string; disabled: boolean; onChange: (file: File | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null); // "Add proof", or the X that takes its place
  const helpId = useId();
  // The button that was pressed makes place for the other one: the focus goes on to that
  const moved = useRef(false);
  useEffect(() => {
    if (moved.current) button.current?.focus();
    moved.current = false;
  }, [file]);
  function change(next: File | null) {
    moved.current = true;
    onChange(next);
  }
  return (
    <div>
      <input
        ref={input}
        type="file"
        accept={FILE_RULES.club_proof.types.join(",")}
        tabIndex={-1}
        aria-hidden
        className="hidden"
        onChange={(event) => {
          const chosen = event.target.files?.[0];
          event.target.value = ""; // lets the same file be chosen again
          if (chosen) change(chosen);
        }}
      />
      {file ? (
        <div className={cn(row, "flex items-center gap-3 py-1.5 pr-1 pl-3")}>
          <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-wash text-accent">
            <FileText className="size-5" strokeWidth={1.8} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 text-[15px] font-semibold break-all">{file.name}</span>
            <span className="block text-[13px] text-muted-foreground">{megabytes(file.size)}</span>
          </span>
          <button
            ref={button}
            type="button"
            aria-label={`Remove ${file.name}`}
            disabled={disabled}
            onClick={() => change(null)}
            className={cn(barButton, "text-muted-foreground hover:bg-background disabled:opacity-60")}
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
      ) : (
        // data-invalid: the form gives the focus to the first mistake (components/ui/form.tsx)
        <button
          ref={button}
          type="button"
          onClick={() => input.current?.click()}
          disabled={disabled}
          aria-describedby={helpId}
          data-invalid={error ? true : undefined}
          className={buttons.accent}
        >
          <Paperclip className="size-4" aria-hidden /> Add proof
        </button>
      )}
      <p id={helpId} role={error ? "alert" : undefined} className={cn("mt-2 text-[13px]", error ? "text-destructive" : "text-muted-foreground")}>
        {error || "PDF, JPEG or PNG, at most 10 MB: for example an approval document or a letter from your advisor."}
      </p>
    </div>
  );
}
