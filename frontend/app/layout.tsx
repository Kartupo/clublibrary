import type { Metadata } from "next";
import { Suspense } from "react";
import "@fontsource-variable/dm-sans";
import "@fontsource/archivo-black";
import "./globals.css";

import { WelcomeFrame } from "@/components/welcome-frame";
import { THEME_SCRIPT } from "@/lib/theme";

export const metadata: Metadata = {
  title: "Clublibrary",
  description: "Social platform for university student clubs and project teams",
};

// Fonts are bundled from npm (@fontsource), so nothing is fetched from Google at run time:
// DM Sans for text, Archivo Black for the logo and big headlines (font-display).
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the script below adds "dark" to <html> before React starts
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        {/* Suspense: on pages with a changing address part (/users/[id]) the
            address is only known in the browser, so the frame waits for it */}
        <Suspense>
          <WelcomeFrame>{children}</WelcomeFrame>
        </Suspense>
      </body>
    </html>
  );
}
