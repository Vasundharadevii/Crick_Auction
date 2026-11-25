import React from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Trophy,
  LayoutDashboard,
  Search,
  LogIn,
  LogOut,
  PlusCircle,
} from "lucide-react";
import { useAuth } from "../hooks/useAuth";

export const MainLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const isActive = (path: string) =>
    location.pathname === path
      ? "text-teal-800 bg-teal-50 border-teal-200 font-semibold"
      : "text-slate-600 hover:text-slate-900 hover:bg-slate-100 border-transparent";

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f7f9] text-slate-900">
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <div className="w-10 h-10 rounded-xl bg-teal-700 flex items-center justify-center shadow-sm">
              <Trophy className="w-5 h-5 text-white" />
            </div>
            <div className="leading-tight">
              <span className="font-display text-xl font-extrabold tracking-tight text-slate-900">
                Cric<span className="text-teal-700">Bid</span>
              </span>
              <span className="block text-[11px] font-medium text-slate-500">
                Cricket Auction Manager
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-1.5 min-w-0">
            <Link
              to="/"
              className={`px-3.5 py-2 rounded-lg text-sm border transition whitespace-nowrap ${isActive("/")}`}
            >
              Tournaments
            </Link>
            <Link
              to="/registration-status"
              className={`px-3.5 py-2 rounded-lg text-sm border transition inline-flex items-center gap-1.5 whitespace-nowrap ${isActive(
                "/registration-status"
              )}`}
            >
              <Search className="w-4 h-4" /> Check Status
            </Link>
            {user && (
              <>
                <Link
                  to="/dashboard"
                  className={`px-3.5 py-2 rounded-lg text-sm border transition inline-flex items-center gap-1.5 whitespace-nowrap ${isActive(
                    "/dashboard"
                  )}`}
                >
                  <LayoutDashboard className="w-4 h-4" /> Dashboard
                </Link>
                {(user.role === "ADMIN" || user.role === "ORGANIZER") && (
                  <Link
                    to="/dashboard/tournaments/new"
                    className={`hidden lg:inline-flex px-3.5 py-2 rounded-lg text-sm border transition items-center gap-1.5 whitespace-nowrap ${isActive(
                      "/dashboard/tournaments/new"
                    )}`}
                  >
                    <PlusCircle className="w-4 h-4" /> New Tournament
                  </Link>
                )}
              </>
            )}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {user ? (
              <div className="flex items-center gap-3">
                <div className="hidden lg:block text-right leading-tight">
                  <div className="text-sm font-semibold text-slate-900">{user.full_name}</div>
                  <div className="text-[11px] font-medium text-teal-700 uppercase tracking-wide">
                    {user.role}
                  </div>
                </div>
                <button
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-sm font-medium text-slate-700 transition"
                >
                  <LogOut className="w-4 h-4" /> Logout
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm shadow-sm transition"
              >
                <LogIn className="w-4 h-4" /> Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-slate-200 bg-white py-5 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-sm text-slate-500">
          <div>
            <strong className="text-slate-800">CricBid</strong> — Cricket Player Auction Platform
          </div>
          <div>Real-Time Live Auction • Dynamic Purse & Squad Protection</div>
        </div>
      </footer>
    </div>
  );
};
