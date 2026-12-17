import { AppShell } from "@/components/app-shell";

// Every page in this folder is for logged-in users and gets the main menu.
// "(app)" groups the pages without adding "/app" to their address.
export default function AppLayout({ children }: LayoutProps<"/">) {
  return <AppShell>{children}</AppShell>;
}
