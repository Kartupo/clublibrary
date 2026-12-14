import { AppShell } from "@/components/app-shell";

// Every page in this folder is for logged-in users and gets the main menu.
// "(app)" groups the pages without adding "/app" to their address.
// `modal` is the window over a page: a post opened from a list (app/(app)/@modal).
export default function AppLayout({ children, modal }: LayoutProps<"/">) {
  return <AppShell modal={modal}>{children}</AppShell>;
}
