"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { api, ApiError, type Account, type ProfileView } from "./api";
import type { Range } from "../app/meal-calendar";

async function fetchProfile(): Promise<ProfileView | null> {
  try {
    return await api<ProfileView>("/me/profile");
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

type WorkspaceContextValue = {
  account: Account | null;
  profile: ProfileView | null;
  loading: boolean;
  initialized: boolean;
  error: unknown;
  notice: string;
  mealRange: Range | undefined;
  chatDraft: string;
  catalogQuery: string;
  ensureLoaded: () => Promise<void>;
  refreshSession: () => Promise<void>;
  loadProfile: () => Promise<ProfileView | null>;
  saveProfile: (view: ProfileView) => void;
  clearProfile: () => void;
  setAccount: (account: Account | null) => void;
  setProfile: (profile: ProfileView | null) => void;
  setError: (error: unknown) => void;
  setNotice: (notice: string) => void;
  setMealRange: (range: Range | undefined) => void;
  setChatDraft: (draft: string) => void;
  setCatalogQuery: (query: string) => void;
  login: (user: Account) => Promise<ProfileView | null>;
  signedOut: (message?: string) => void;
  logout: () => Promise<boolean>;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null>(null);
  const [profile, setProfile] = useState<ProfileView | null>(null);
  const [loading, setLoading] = useState(false);
  const [initialized, setInitialized] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState("");
  const [mealRange, setMealRange] = useState<Range | undefined>(undefined);
  const [chatDraft, setChatDraft] = useState("");
  const [catalogQuery, setCatalogQuery] = useState("");
  const inflight = useRef<Promise<void> | null>(null);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === "nutrition-auth-change") window.location.reload();
    };
    const onSessionChanged = () => {
      setAccount(null);
      setProfile(null);
      setError(null);
      setNotice("Phiên đăng nhập đã thay đổi hoặc hết hạn. Vui lòng đăng nhập lại.");
      setInitialized(true);
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("nutrition-session-changed", onSessionChanged);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("nutrition-session-changed", onSessionChanged);
    };
  }, []);

  const refreshSession = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const user = await api<Account>("/auth/me");
      setAccount(user);
      const p = await fetchProfile();
      setProfile(p);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        setAccount(null);
        setProfile(null);
      } else {
        setError(e);
      }
    } finally {
      setLoading(false);
      setInitialized(true);
    }
  }, []);

  const ensureLoaded = useCallback(async () => {
    if (initialized) return;
    if (!inflight.current) {
      inflight.current = refreshSession().finally(() => {
        inflight.current = null;
      });
    }
    await inflight.current;
  }, [initialized, refreshSession]);

  const loadProfile = useCallback(async () => {
    const p = await fetchProfile();
    setProfile(p);
    return p;
  }, []);

  const saveProfile = useCallback((p: ProfileView) => {
    setProfile(p);
    setAccount(previous => (previous ? { ...previous, birthDate: p.profile.birthDate } : null));
  }, []);

  const clearProfile = useCallback(() => {
    setProfile(null);
  }, []);

  const login = useCallback(async (user: Account) => {
    setAccount(user);
    setError(null);
    setNotice("");
    setInitialized(true);
    const p = await fetchProfile();
    setProfile(p);
    return p;
  }, []);

  const signedOut = useCallback((message = "") => {
    setAccount(null);
    setProfile(null);
    setError(null);
    setNotice(message);
    setMealRange(undefined);
    setChatDraft("");
    setCatalogQuery("");
    setInitialized(true);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api("/auth/logout", "POST");
      signedOut("Bạn đã đăng xuất.");
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        signedOut("Phiên đã hết hạn. Vui lòng đăng nhập lại.");
        return true;
      }
      setError(e);
      return false;
    }
  }, [signedOut]);

  return (
    <WorkspaceContext.Provider
      value={{
        account,
        profile,
        loading,
        initialized,
        error,
        notice,
        mealRange,
        chatDraft,
        catalogQuery,
        ensureLoaded,
        refreshSession,
        loadProfile,
        saveProfile,
        clearProfile,
        setAccount,
        setProfile,
        setError,
        setNotice,
        setMealRange,
        setChatDraft,
        setCatalogQuery,
        login,
        signedOut,
        logout,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used inside WorkspaceProvider");
  }
  return ctx;
}
