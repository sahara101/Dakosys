"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import type { AuthMeResponse } from "@/types/api";

interface AuthContextValue {
  me: AuthMeResponse | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<AuthMeResponse | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<AuthMeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (): Promise<AuthMeResponse | null> => {
    try {
      const result = await api.getAuthMe();
      setMe(result);
      setError(null);
      return result;
    } catch (err) {
      setMe(null);
      setError(err instanceof Error ? err.message : "Unable to reach the server");
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo<AuthContextValue>(
    () => ({ me, loading, error, refresh }),
    [me, loading, error, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
