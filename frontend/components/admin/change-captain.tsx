"use client";

import { useState, type FormEvent } from "react";

import { Avatar } from "@/components/avatar";
import { SelectField } from "@/components/ui/form";
import type { ClubMember } from "@/lib/clubs";
import { personLine } from "@/lib/display";
import { buttons, card } from "@/lib/styles";
import { cn } from "@/lib/utils";

// An administrator gives a club another Captain, e.g. when the old one graduated (W-02, FR-30,
// FR-31): one of its members, and the old Captain stays as a member.
export function ChangeCaptain({ members, busy, onChange }: { members: ClubMember[]; busy: boolean; onChange: (member: ClubMember) => Promise<boolean> }) {
  const captain = members.find((member) => member.role === "captain");
  const others = members.filter((member) => member !== captain);
  const [chosen, setChosen] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const member = others.find((one) => String(one.user_id) === chosen);
    setError(member ? "" : "Choose a member first");
    if (!member) event.currentTarget.querySelector("select")?.focus();
    else if (await onChange(member)) setChosen("");
  }

  return (
    <section aria-labelledby="change-captain" className={cn(card, "border-2 border-sand p-5")}>
      <h2 id="change-captain" className="font-display text-[17px] tracking-[-0.02em]">
        Change the Captain
      </h2>
      <p className="mt-2 text-[13px] text-muted-foreground">Current Captain</p>
      {captain ? (
        <p className="mt-1 flex items-center gap-2.5 font-bold">
          <Avatar name={captain.name} photoUrl={captain.photo_url} size={36} />
          <span className="min-w-0 truncate">{captain.name}</span>
        </p>
      ) : (
        <p className="mt-1 text-sm">This club has no Captain.</p>
      )}
      {others.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">Nobody else is in the club. The new Captain must be a member.</p>
      ) : (
        <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-3.5">
          <SelectField
            label="New Captain"
            value={chosen}
            onChange={(event) => {
              setChosen(event.target.value);
              setError("");
            }}
            error={error}
            hint={`Only current members.${captain ? ` ${captain.name} becomes a Member.` : ""}`}
          >
            <option value="">Choose a member</option>
            {others.map((member) => (
              <option key={member.user_id} value={member.user_id}>
                {[member.name, personLine(member)].filter(Boolean).join(", ")}
              </option>
            ))}
          </SelectField>
          {/* aria-disabled and not disabled: the button keeps the keyboard focus */}
          <button type="submit" aria-disabled={busy || undefined} className={cn(buttons.primary, "w-full")}>
            Change Captain
          </button>
        </form>
      )}
    </section>
  );
}
