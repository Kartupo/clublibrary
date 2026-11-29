import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Clublibrary",
  description: "Social platform for university student clubs and project teams",
};

// The style guide uses the system font, so no font is downloaded here;
// --font-sans in globals.css holds the system font stack.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
