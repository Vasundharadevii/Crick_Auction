import React from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Trophy,
  LayoutDashboard,
  Search,
  LogIn,
  LogOut,
  PlusCircle,
  Radio,
} from "lucide-react";
import { useAuth } from "../hooks/useAuth";

export const MainLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const isActive = (path: string) =>
    location.pathname === path
      ? "text-cyan-300 bg-cyan-500/15 border-cyan-400/40"
      : "text-blue-100/80 hover:text-white hover:bg-white/5 border-transparent";

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#030a1c] text-white">
      <header className="sticky top-0 z-40 bg-[#040d24]/92 backdrop-blur-md border-b border-cyan-400/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center shadow-neon-cyan">
              <Trophy className="w-5 h-5 text-slate-950" />
            </div>
            <div className="leading-none">
              <span className="font-display text-xl font-bold tracking-wider text-white">
                CRIC<span className="text-cyan-400">BID</span>
              </span>
              <span className="block text-[9px] uppercase tracking-[0.25em] text-blue-300/80">
                Live Auction Broadcast
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-1 min-w-0">
            <Link
              to="/"
              className={`px-2.5 lg:px-3.5 py-2 rounded-lg text-xs lg:text-sm font-medium border transition whitespace-nowrap ${isActive("/")}`}
            >
              Tournaments
            </Link>
            <Link
              to="/registration-status"
              className={`px-2.5 lg:px-3.5 py-2 rounded-lg text-xs lg:text-sm font-medium border transition flex items-center gap-1.5 whitespace-nowrap ${isActive(
                "/registration-status"
              )}`}
            >
              <Search className="w-3.5 h-3.5" /> Status
            </Link>
            {user && (
              <>
                <Link
                  to="/dashboard"
                  className={`px-2.5 lg:px-3.5 py-2 rounded-lg text-xs lg:text-sm font-medium border transition flex items-center gap-1.5 whitespace-nowrap ${isActive(
                    "/dashboard"
                  )}`}
                >
                  <LayoutDashboard className="w-3.5 h-3.5" /> Dashboard
                </Link>
                {(user.role === "ADMIN" || user.role === "ORGANIZER") && (
                  <Link
                    to="/dashboard/tournaments/new"
                    className={`hidden lg:flex px-3.5 py-2 rounded-lg text-sm font-medium border transition items-center gap-1.5 whitespace-nowrap ${isActive(
                      "/dashboard/tournaments/new"
                    )}`}
                  >
                    <PlusCircle className="w-4 h-4" /> Create Tournament
                  </Link>
                )}
              </>
            )}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {user ? (
              <div className="flex items-center gap-2.5">
                <div className="hidden lg:block text-right leading-tight">
                  <div className="text-xs font-semibold text-white">{user.full_name}</div>
                  <div className="text-[10px] uppercase tracking-wider text-cyan-300">
                    {user.role}
                  </div>
                </div>
                <button
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" /> Logout
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold text-sm shadow-neon-cyan transition"
              >
                <LogIn className="w-4 h-4" /> Organizer / Operator Login
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-cyan-400/15 bg-[#020714] py-6 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-cyan-400" />
            <span>
              <strong className="text-white">CricBid</strong> — Cricket Player Auction Management &
              Live LED Broadcast Platform
            </span>
          </div>
          <div>Real-Time WebSocket Engine • Dynamic Max-Bid Validator • Fullscreen Broadcast Ready</div>
        </div>
      </footer>
    </div>
  );
};
