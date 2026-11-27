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
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem("cricbid_token"));
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const bootstrap = async () => {
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const res = await api.get<User>("/auth/me/");
        setUser(res.data);
      } catch {
        localStorage.removeItem("cricbid_token");
        setToken(null);
        setUser(null);
      } finally {
        setLoading(false);
      }
    };
    bootstrap();
  }, [token]);

  const login = async (username: string, password: string) => {
    const res = await api.post<{ token: string; user: User }>("/auth/login/", {
      username,
      password,
    });
    localStorage.setItem("cricbid_token", res.data.token);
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
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, adminLogin, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
