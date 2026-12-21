import React from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Trophy,
  LayoutDashboard,
  Search,
  LogIn,
  LogOut,
  PlusCircle,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "../hooks/useAuth";

export const MainLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const isActive = (path: string) =>
    location.pathname === path
      ? "text-[#102e6b] bg-[#e9effa] border-[#b6cae8] font-bold"
      : "text-[#293f66] hover:text-[#0f2147] hover:bg-[#efe9db] border-transparent font-medium";

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  const isHomePage = location.pathname === "/";
  const isPlayerRegistration = location.pathname.startsWith("/register/player/");
  const containerClass = isHomePage
    ? "max-w-7xl mx-auto px-4 sm:px-6"
    : "w-full max-w-[1800px] mx-auto px-3 sm:px-5 lg:px-6";

  return (
    <div className="min-h-screen flex flex-col bg-[#f7f3ea] text-[#0f2147]">
      <header className="sticky top-0 z-40 bg-[#fdfaf2]/95 backdrop-blur-md border-b border-[#d9cfbd] shadow-xs">
        <div className={`${containerClass} h-16 flex items-center justify-between gap-4`}>
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <div className="w-10 h-10 rounded-xl bg-[#163d8a] flex items-center justify-center shadow-sm ring-1 ring-amber-400/60">
              <Trophy className="w-5 h-5 text-amber-300" />
            </div>
            <div className="leading-tight">
              <span className="font-display text-xl font-extrabold tracking-tight text-[#0f2147]">
                Hammer<span className="text-[#163d8a]">Sold</span>
              </span>
              <span className="block text-[11px] font-semibold text-[#4a5d80]">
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
            {user && user.role === "ADMIN" && (
              <Link
                to="/admin-portal"
                className={`px-3.5 py-2 rounded-lg text-sm border transition inline-flex items-center gap-1.5 whitespace-nowrap ${isActive(
                  "/admin-portal"
                )}`}
              >
                <ShieldCheck className="w-4 h-4" /> Admin Portal
              </Link>
            )}
            {user && user.role !== "ADMIN" && (
              <>
                <Link
                  to="/dashboard"
                  className={`px-3.5 py-2 rounded-lg text-sm border transition inline-flex items-center gap-1.5 whitespace-nowrap ${isActive(
                    "/dashboard"
                  )}`}
                >
                  <LayoutDashboard className="w-4 h-4" /> Dashboard
                </Link>
                {user.role === "ORGANIZER" && (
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
                  <div className="text-sm font-bold text-[#0f2147]">
                    {user.organization_name || user.full_name}
                  </div>
                  <div className="text-[11px] font-bold text-[#8a5d07] uppercase tracking-wide">
                    {user.role === "ADMIN" ? "Platform Admin" : "Organizer"}
                  </div>
                </div>
                <button
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg btn-secondary text-sm"
                >
                  <LogOut className="w-4 h-4" /> Logout
                </button>
              </div>
            ) : isPlayerRegistration ? null : (
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg btn-primary text-sm"
              >
                <LogIn className="w-4 h-4" /> Organizer Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-[#d9cfbd] bg-[#fdfaf2] py-5 mt-12">
        <div className={`${containerClass} flex flex-col sm:flex-row items-center justify-between gap-2 text-sm text-[#354c73]`}>
          <div>
            <strong className="text-[#0f2147]">HammerSold</strong> — Cricket Player Auction Platform
          </div>
          <div>Real-Time Live Auction • Star / Gold / Silver Categories • Purse Protection</div>
        </div>
      </footer>
    </div>
  );
};
