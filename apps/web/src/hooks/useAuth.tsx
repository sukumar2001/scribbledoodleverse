import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { UserProfileDTO } from '@doodleverse/shared';
import { api, getStoredAuthToken, setStoredAuthToken } from '@/services/api';

const GUEST_PREFS_KEY = 'doodleverse_guest_prefs';

interface GuestPrefs {
  displayName: string;
  avatarId: string;
}

interface AuthContextValue {
  user: UserProfileDTO | null;
  loading: boolean;
  guestPrefs: GuestPrefs;
  setGuestPrefs: (prefs: GuestPrefs) => void;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, displayName: string, password: string, avatarId?: string) => Promise<void>;
  continueAsGuest: (displayName: string, avatarId?: string) => Promise<UserProfileDTO>;
  updateProfile: (patch: { displayName?: string; avatarId?: string }) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function loadGuestPrefs(): GuestPrefs {
  try {
    const raw = localStorage.getItem(GUEST_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GuestPrefs>;
      return {
        displayName: parsed.displayName || 'Sketcher',
        avatarId: parsed.avatarId || 'astro',
      };
    }
  } catch {
    // ignore
  }
  return { displayName: '', avatarId: 'astro' };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfileDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [guestPrefs, setGuestPrefsState] = useState<GuestPrefs>(loadGuestPrefs);

  const setGuestPrefs = useCallback((prefs: GuestPrefs) => {
    setGuestPrefsState(prefs);
    localStorage.setItem(GUEST_PREFS_KEY, JSON.stringify(prefs));
  }, []);

  useEffect(() => {
    const token = getStoredAuthToken();
    if (!token) {
      setLoading(false);
      return;
    }
    api
      .getMe()
      .then((res) => {
        setUser(res.user);
        setGuestPrefs({ displayName: res.user.displayName, avatarId: res.user.avatarId });
      })
      .catch(() => {
        setStoredAuthToken(null);
      })
      .finally(() => setLoading(false));
  }, [setGuestPrefs]);

  const login = useCallback(
    async (username: string, password: string) => {
      const res = await api.login({ username, password });
      setStoredAuthToken(res.token);
      setUser(res.user);
      setGuestPrefs({ displayName: res.user.displayName, avatarId: res.user.avatarId });
    },
    [setGuestPrefs],
  );

  const register = useCallback(
    async (username: string, displayName: string, password: string, avatarId?: string) => {
      const res = await api.register({ username, displayName, password, avatarId });
      setStoredAuthToken(res.token);
      setUser(res.user);
      setGuestPrefs({ displayName: res.user.displayName, avatarId: res.user.avatarId });
    },
    [setGuestPrefs],
  );

  const continueAsGuest = useCallback(
    async (displayName: string, avatarId?: string) => {
      const res = await api.createGuest({ displayName, avatarId });
      setStoredAuthToken(res.token);
      setUser(res.user);
      setGuestPrefs({ displayName: res.user.displayName, avatarId: res.user.avatarId });
      return res.user;
    },
    [setGuestPrefs],
  );

  const updateProfile = useCallback(
    async (patch: { displayName?: string; avatarId?: string }) => {
      if (user) {
        const res = await api.updateProfile(patch);
        setUser(res.user);
        setGuestPrefs({ displayName: res.user.displayName, avatarId: res.user.avatarId });
      } else {
        setGuestPrefs({
          displayName: patch.displayName ?? guestPrefs.displayName,
          avatarId: patch.avatarId ?? guestPrefs.avatarId,
        });
      }
    },
    [guestPrefs, setGuestPrefs, user],
  );

  const logout = useCallback(() => {
    setStoredAuthToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        guestPrefs,
        setGuestPrefs,
        login,
        register,
        continueAsGuest,
        updateProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
