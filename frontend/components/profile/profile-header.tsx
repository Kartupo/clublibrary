import type { ReactNode } from "react";

import { Avatar } from "@/components/avatar";
import { interestList, studyYearLabel } from "@/lib/display";

type Person = {
  name: string;
  department: string | null;
  study_year: number | null;
  interests: string | null;
  photo_url: string | null;
};

// The top card of a profile: photo, name, department and year, interests as
// chips. `action` is the button on the right (Edit profile on your own
// profile), `stats` the counts under it.
export function ProfileHeader({ person, action, stats }: { person: Person; action?: ReactNode; stats?: { value: number; label: string }[] }) {
  const details = [person.department, studyYearLabel(person.study_year)].filter(Boolean).join(", ");
  const interests = interestList(person.interests);

  return (
    <section className="relative overflow-hidden rounded-[18px] bg-white px-5 pb-6 shadow-[0_1px_2px_rgba(59,47,38,.06),0_6px_18px_rgba(59,47,38,.06)] sm:px-7">
      <div aria-hidden className="dot-band absolute inset-x-0 top-0 h-[92px]" />
      <div className="relative flex flex-col gap-5 pt-10 sm:flex-row sm:items-end sm:gap-7">
        <Avatar name={person.name} photoUrl={person.photo_url} size={124} className="border-[6px] border-white shadow-[0_6px_18px_rgba(59,47,38,.12)]" />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-[30px] leading-tight tracking-[-0.025em] break-words sm:text-[34px]">{person.name}</h1>
          {details ? <p className="mt-1 text-muted-foreground">{details}</p> : null}
          {interests.length > 0 ? (
            <ul aria-label="Interests" className="mt-3 flex flex-wrap gap-2">
              {interests.map((item) => (
                <li key={item} className="rounded-full border border-[#E7DCC8] bg-white px-3 py-1.5 text-[13.5px] font-semibold">
                  {item}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        {action || stats ? (
          <div className="flex flex-row-reverse items-center justify-between gap-4 sm:flex-col sm:items-end">
            {action}
            {stats ? (
              <dl className="flex gap-6">
                {stats.map((stat) => (
                  <div key={stat.label} className="flex flex-col-reverse">
                    <dt className="text-[13px] text-muted-foreground">{stat.label}</dt>
                    <dd className="font-display text-xl">{stat.value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
