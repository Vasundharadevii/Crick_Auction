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
      ? "text-[#173c2d] bg-[#e7efe9] border-[#bfd3c7] font-semibold"
      : "text-[#4a5751] hover:text-[#1c2421] hover:bg-[#ebe5d8] border-transparent";

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f2eee5] text-[#1c2421]">
      <header className="sticky top-0 z-40 bg-[#f8f5ed]/95 backdrop-blur-md border-b border-[#ddd4c3]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <div className="w-10 h-10 rounded-xl bg-[#1f4d3a] flex items-center justify-center shadow-sm ring-1 ring-[#c89a45]/40">
              <Trophy className="w-5 h-5 text-[#e6c276]" />
            </div>
            <div className="leading-tight">
              <span className="font-display text-xl font-extrabold tracking-tight text-[#1c2421]">
                Cric<span className="text-[#1f4d3a]">Bid</span>
              </span>
              <span className="block text-[11px] font-medium text-[#6c6455]">
                Cricket Auction Platform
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
                  <div className="text-sm font-semibold text-[#1c2421]">{user.full_name}</div>
                  <div className="text-[11px] font-semibold text-[#8c6520] uppercase tracking-wide">
                    {user.role}
                  </div>
                </div>
                <button
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg btn-secondary text-sm"
                >
                  <LogOut className="w-4 h-4" /> Logout
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg btn-primary text-sm"
              >
                <LogIn className="w-4 h-4" /> Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-[#ddd4c3] bg-[#eae4d6] py-5 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-sm text-[#575146]">
          <div>
            <strong className="text-[#1c2421]">CricBid</strong> — Cricket Player Auction Platform
          </div>
          <div>Real-Time Live Auction • Tournament-Level Pricing • Purse Protection</div>
        </div>
      </footer>
    </div>
  );
};
