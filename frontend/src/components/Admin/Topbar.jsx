import React, { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { LuMenu, LuShield, LuUser } from "react-icons/lu";
import { useAuth } from "../../context/AuthContext";

const PAGE_TITLES = {
  "/admin": "Dashboard Overview",
  "/admin/movies": "Movie Catalog",
  "/admin/show": "Showtime Schedules",
  "/admin/booking": "Seat Occupancy Matrix",
};

const Topbar = ({ onOpenMobileDrawer }) => {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.picture]);

  const title = PAGE_TITLES[pathname] || "Admin Console";

  return (
    <header className="h-16 px-4 sm:px-6 bg-[#15151C]/80 backdrop-blur-md border-b border-white/[0.08] flex items-center justify-between gap-4 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileDrawer}
          aria-label="Open admin menu"
          className="lg:hidden p-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-zinc-200 hover:text-white cursor-pointer"
        >
          <LuMenu className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <h1 className="font-heading text-base sm:text-lg font-bold text-white truncate">
            {title}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E11D48]/15 border border-[#E11D48]/30 text-[11px] font-medium text-rose-200">
          <LuShield className="w-3 h-3 text-[#E11D48]" />
          Admin
        </span>

        <div className="flex items-center gap-2.5 pl-1.5 pr-3 py-1 rounded-full bg-[#0B0B0F] border border-white/10">
          {user?.picture && !avatarFailed ? (
            <img
              src={user.picture}
              alt={user.name || "Admin"}
              onError={() => setAvatarFailed(true)}
              className="w-7 h-7 rounded-full object-cover"
            />
          ) : (
            <span className="w-7 h-7 rounded-full bg-[#E11D48]/20 text-[#E11D48] flex items-center justify-center">
              <LuUser className="w-4 h-4" />
            </span>
          )}
          <span className="text-xs font-medium text-zinc-200 max-w-[110px] truncate">
            {user?.name || "Admin"}
          </span>
        </div>
      </div>
    </header>
  );
};

export default Topbar;
