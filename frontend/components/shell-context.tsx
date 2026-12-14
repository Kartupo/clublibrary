"use client";

import { createContext, useContext, useLayoutEffect } from "react";

type Shell = {
  logOut: () => void;
  leaving: boolean; // the log out is on its way
  // Hides parts of the phone menu while a page that brings its own is shown; the answer undoes it
  hide: (parts: { bar: boolean; tabs: boolean }) => () => void;
};

export const ShellContext = createContext<Shell>({ logOut: () => {}, leaving: false, hide: () => () => {} });

export const useShell = () => useContext(ShellContext);

// For a page that on phones has its own bar at the top (a form, a post) or its own buttons at the
// bottom (an event's answer): `bar: false` hides the logo bar, `tabs: false` the five tabs.
// Next.js keeps a page the user left hidden in the document and runs this clean-up then, so the
// next page has its menu again.
export function usePhonePage({ bar = true, tabs = true }: { bar?: boolean; tabs?: boolean }) {
  const { hide } = useShell();
  useLayoutEffect(() => hide({ bar: !bar, tabs: !tabs }), [hide, bar, tabs]);
}
