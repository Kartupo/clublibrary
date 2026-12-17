import type { ReactNode } from "react";


// The form card of the screens before login (sign up, verify, log in, password
// reset). The moving scene around it comes from WelcomeFrame (app/layout.tsx).
// On wide screens the card is centred on the whole screen, like the colour circle.
// The card is frosted glass with the dot pattern and tilted sticker of the feed cards.
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-10 sm:absolute sm:inset-0 sm:z-[5] sm:py-0">
      <div className="auth-content auth-card w-full max-w-[380px] p-6 text-foreground sm:px-7">
        <span aria-hidden className="sticker" style={{ background: "#2F7FA3" }}>
          HI!
        </span>
        <div className="relative">{children}</div>
      </div>
    </main>
  );
}
