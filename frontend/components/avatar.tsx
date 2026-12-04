import { initials } from "@/lib/display";

// A person's round photo, or their initials on teal when there is no photo.
export function Avatar({ name, photoUrl, size, className = "" }: { name: string; photoUrl: string | null; size: number; className?: string }) {
  const style = { width: size, height: size };
  if (photoUrl) {
    // eslint-disable-next-line @next/next/no-img-element -- Cloudinary already serves resized images
    return <img src={photoUrl} alt="" style={style} className={`shrink-0 rounded-full object-cover ${className}`} />;
  }
  return (
    <span
      aria-hidden
      style={{ ...style, fontSize: size * 0.36 }}
      className={`grid shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,#2F7FA3,#1F5F5B)] font-bold text-white ${className}`}
    >
      {initials(name)}
    </span>
  );
}
