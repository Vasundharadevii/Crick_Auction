import React, { createContext, useContext, useEffect, useState } from "react";
import { api } from "../services/api";
import { User } from "../types";

interface RegisterResult {
  pending_approval?: boolean;
  detail?: string;
  user: User;
}

interface AuthContextValue {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<User>;
  adminLogin: (username: string, password: string) => Promise<User>;
  register: (payload: Record<string, string>) => Promise<RegisterResult>;
  logout: () => Promise<void>;
  updateSession: (newToken: string, updatedUser: User) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readCachedUser(): User | null {
  try {
    const raw = localStorage.getItem("cricbid_user");
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem("cricbid_token"));
  const [user, setUser] = useState<User | null>(() =>
    localStorage.getItem("cricbid_token") ? readCachedUser() : null
  );
  const [loading, setLoading] = useState<boolean>(() =>
    Boolean(localStorage.getItem("cricbid_token") && !readCachedUser())
  );

  useEffect(() => {
    let cancelled = false;
    let retryTimer: number | null = null;

    const bootstrap = async (attempt = 0) => {
      if (!token) {
        setUser(null);
        setLoading(false);
        return;
      }
      try {
        const res = await api.get<User>("/auth/me/");
        if (cancelled) return;
        localStorage.setItem("cricbid_user", JSON.stringify(res.data));
        setUser(res.data);
        setLoading(false);
      } catch (err: any) {
        if (cancelled) return;
        const status = err?.response?.status;
        // Only log out when backend explicitly rejects the token (401/403).
        // Never wipe operator login on Render cold-starts or temporary network errors.
        if (status === 401 || status === 403) {
          localStorage.removeItem("cricbid_token");
          localStorage.removeItem("cricbid_user");
          setToken(null);
          setUser(null);
          setLoading(false);
        } else if (attempt < 2) {
          retryTimer = window.setTimeout(() => bootstrap(attempt + 1), 3500);
        } else {
          setLoading(false);
        }
      }
    };

    bootstrap();
    return () => {
      cancelled = true;
      if (retryTimer) window.clearTimeout(retryTimer);
    };
  }, [token]);

  const login = async (username: string, password: string) => {
    const res = await api.post<{ token: string; user: User }>("/auth/login/", {
      username,
      password,
    });
    localStorage.setItem("cricbid_token", res.data.token);
    localStorage.setItem("cricbid_user", JSON.stringify(res.data.user));
    setToken(res.data.token);
    setUser(res.data.user);
    return res.data.user;
  };

  const adminLogin = async (username: string, password: string) => {
    const res = await api.post<{ token: string; user: User }>("/auth/admin-login/", {
      username,
      password,
    });
    localStorage.setItem("cricbid_token", res.data.token);
    localStorage.setItem("cricbid_user", JSON.stringify(res.data.user));
    setToken(res.data.token);
    setUser(res.data.user);
    return res.data.user;
  };

  const register = async (payload: Record<string, string>): Promise<RegisterResult> => {
    const res = await api.post<{
      token?: string;
      pending_approval?: boolean;
      detail?: string;
      user: User;
    }>("/auth/register/", payload);
    if (res.data.token && !res.data.pending_approval) {
      localStorage.setItem("cricbid_token", res.data.token);
      localStorage.setItem("cricbid_user", JSON.stringify(res.data.user));
      setToken(res.data.token);
      setUser(res.data.user);
    }
    return {
      pending_approval: res.data.pending_approval,
      detail: res.data.detail,
      user: res.data.user,
    };
  };

  const logout = async () => {
    try {
      await api.post("/auth/logout/");
    } catch {
      // ignore network error on logout
    }
    localStorage.removeItem("cricbid_token");
    localStorage.removeItem("cricbid_user");
    setToken(null);
    setUser(null);
  };

  const updateSession = (newToken: string, updatedUser: User) => {
    localStorage.setItem("cricbid_token", newToken);
    localStorage.setItem("cricbid_user", JSON.stringify(updatedUser));
    setToken(newToken);
    setUser(updatedUser);
  };

  return (
    <AuthContext.Provider
      value={{ user, token, loading, login, adminLogin, register, logout, updateSession }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
