import { categoryOf, clubInitials } from "@/lib/display";
import type { ClubCard } from "@/lib/profile";

// A club's logo in a small rounded square, or its initials on the category colour.
export function ClubBadge({ club, size, className = "" }: { club: ClubCard; size: number; className?: string }) {
  const style = { width: size, height: size, borderRadius: size * 0.28 };
  if (club.logo_url) {
    // eslint-disable-next-line @next/next/no-img-element -- Cloudinary already serves resized images
    return <img src={club.logo_url} alt="" style={style} className={`shrink-0 bg-card object-cover ${className}`} />;
  }
  return (
    <span
      aria-hidden
      style={{ ...style, background: categoryOf(club.category).color, fontSize: size * 0.32 }}
      className={`grid shrink-0 place-items-center font-bold text-white ${className}`}
    >
      {clubInitials(club.name)}
    </span>
  );
}

// The same, as a circle with a ring in the category colour (used in the "Following" row).
export function ClubRing({ club, size }: { club: ClubCard; size: number }) {
  const color = categoryOf(club.category).color;
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, borderColor: color }}
      className="grid shrink-0 place-items-center overflow-hidden rounded-full border-[4px] bg-card p-[3px] shadow-raised"
    >
      {club.logo_url ? (
        // eslint-disable-next-line @next/next/no-img-element -- Cloudinary already serves resized images
        <img src={club.logo_url} alt="" className="size-full rounded-full object-cover" />
      ) : (
        <span style={{ background: color, fontSize: size * 0.3 }} className="grid size-full place-items-center rounded-full font-bold text-white">
          {clubInitials(club.name)}
        </span>
      )}
    </span>
  );
}
