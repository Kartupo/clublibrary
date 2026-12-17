"use client";

import { useState, type FormEvent } from "react";

import { TextAreaField } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { Notice } from "@/components/ui/states";
import { REJECTION_REASON_MAX, type AdminClubRequest } from "@/lib/club-requests";
import { buttons } from "@/lib/styles";
import { useAction } from "@/lib/use-action";

// Asks why a request is rejected: the requester reads the reason in My club requests (FR-29)
export function RejectRequest({
  request,
  onClose,
  onReject,
  onDone,
}: {
  request: AdminClubRequest | null; // null: closed
  onClose: () => void;
  onReject: (request: AdminClubRequest, reason: string) => Promise<unknown>;
  onDone: (request: AdminClubRequest) => void;
}) {
  const [locked, setLocked] = useState(false);
  return (
    <Modal open={request !== null} onClose={onClose} title={request ? `Reject ${request.name}?` : ""} closeOnBackdrop={false} locked={locked}>
      {request ? (
        <RejectForm
          onBusy={setLocked}
          onCancel={onClose}
          onReject={(reason) => onReject(request, reason)}
          onDone={() => {
            onClose();
            onDone(request);
          }}
        />
      ) : null}
    </Modal>
  );
}

function RejectForm({ onBusy, onCancel, onReject, onDone }: { onBusy: (busy: boolean) => void; onCancel: () => void; onReject: (reason: string) => Promise<unknown>; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const { busy, feedback, run } = useAction();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = reason.trim();
    const problem = !text ? "Write a reason" : text.length > REJECTION_REASON_MAX ? `At most ${REJECTION_REASON_MAX} characters` : "";
    setError(problem);
    if (problem) {
      event.currentTarget.querySelector("textarea")?.focus();
      return;
    }
    onBusy(true);
    const done = await run("reject", () => onReject(text));
    onBusy(false);
    if (done) onDone();
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <TextAreaField
        label="Reason"
        rows={4}
        value={reason}
        onChange={(event) => {
          setReason(event.target.value);
          setError("");
        }}
        readOnly={busy !== null}
        error={error}
        hint="The requester sees it, and can send a new request."
        count={{ now: reason.trim().length, max: REJECTION_REASON_MAX }}
      />
      <Notice feedback={feedback} />
      <div className="flex flex-wrap justify-end gap-2.5">
        <button type="button" onClick={onCancel} disabled={busy !== null} className={buttons.outline}>
          Cancel
        </button>
        <button type="submit" disabled={busy !== null} className={buttons.danger}>
          Reject request
        </button>
      </div>
    </form>
  );
}
