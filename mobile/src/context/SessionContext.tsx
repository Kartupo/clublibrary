import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';

import { logout, restoreSession, type User } from '../api/auth';
import { setAccessToken } from '../api/client';
import { clearSession, updateSavedUser } from '../api/session';

type SessionContextValue = {
  // The logged-in user, or null when logged out
  user: User | null;
  // True while the saved session is read at start-up
  isRestoring: boolean;
  // Why the user was logged out without asking (shown on the log in screen)
  notice: string | null;
  // After a successful log in (login() has already saved the token)
  signIn: (user: User) => void;
  // Keeps the stored user fields (such as an edited name) in sync without changing the token
  updateUser: (user: User) => Promise<void>;
  // The user pressed Log out: logout() in src/api/auth.ts ends the session (FR-15)
  signOut: () => Promise<void>;
  // The server no longer accepts the saved token: it expired, or the user logged
  // out on another device (FR-15). The session is cleared on this device only.
  endSession: (message: string) => Promise<void>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<User | null>(null);
  const [isRestoring, setIsRestoring] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    restoreSession()
      .then((restored) => {
        if (active) setUser(restored);
      })
      .finally(() => {
        if (active) setIsRestoring(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const signIn = useCallback((nextUser: User) => {
    setNotice(null);
    setUser(nextUser);
  }, []);

  const updateUser = useCallback(async (nextUser: User) => {
    setUser(nextUser);
    await updateSavedUser(nextUser);
  }, []);

  const signOut = useCallback(async () => {
    try {
      await logout();
    } finally {
      // Logged out on this device even if something above failed
      setNotice(null);
      setUser(null);
    }
  }, []);

  const endSession = useCallback(async (message: string) => {
    setAccessToken(null);
    await clearSession();
    setNotice(message);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, isRestoring, notice, signIn, updateUser, signOut, endSession }),
    [user, isRestoring, notice, signIn, updateUser, signOut, endSession],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside <SessionProvider>');
  return value;
}
