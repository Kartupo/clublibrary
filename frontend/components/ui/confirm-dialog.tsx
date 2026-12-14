"use client";

import { Modal } from "@/components/ui/modal";
import { Notice } from "@/components/ui/states";
import { buttons } from "@/lib/styles";
import { useAction } from "@/lib/use-action";

export type Question = {
  title: string;
  text: string; // what else happens, e.g. what is deleted with it
  button: string;
  danger?: boolean;
  action: () => Promise<unknown>;
  onDone: () => void;
};

// Asks before something that is hard to take back. While the request runs the window cannot be
// closed; if it fails, the question stays and says why.
export function ConfirmDialog({ question, onClose }: { question: Question | null; onClose: () => void }) {
  const { busy, feedback, run, setFeedback } = useAction();

  function close() {
    setFeedback(null);
    onClose();
  }

  async function confirm(asked: Question) {
    // Also when the window is gone by then (browsers let a second Esc close it): what was asked
    // for has happened, so the page must show it
    if (!(await run("confirm", asked.action))) return;
    close();
    asked.onDone();
  }

  return (
    <Modal open={question !== null} onClose={close} title={question?.title ?? ""} locked={busy !== null}>
      {question ? (
        <>
          <p className="text-[14.5px] text-muted-foreground">{question.text}</p>
          <Notice feedback={feedback} className="mt-4" />
          <div className="mt-6 flex flex-wrap justify-end gap-2.5">
            <button type="button" onClick={close} disabled={busy !== null} className={buttons.outline}>
              Cancel
            </button>
            <button type="button" onClick={() => confirm(question)} disabled={busy !== null} className={question.danger ? buttons.danger : buttons.primary}>
              {question.button}
            </button>
          </div>
        </>
      ) : null}
    </Modal>
  );
}
