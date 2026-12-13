import React from "react";
import { NavLink, Link } from "react-router-dom";
import {
  LuArrowLeft,
  LuCalendarDays,
  LuClapperboard,
  LuLayoutDashboard,
  LuPanelLeftClose,
  LuPanelLeftOpen,
  LuTickets,
  LuX,
} from "react-icons/lu";

const NAV_ITEMS = [
  { to: "/admin", label: "Dashboard", icon: LuLayoutDashboard, end: true },
  { to: "/admin/movies", label: "Movies", icon: LuClapperboard },
  { to: "/admin/show", label: "Showtimes", icon: LuCalendarDays },
  { to: "/admin/booking", label: "Seat Matrix", icon: LuTickets },
];

const Sidebar = ({
  collapsed = false,
  onToggleCollapse,
  mobileOpen = false,
  onCloseMobile,
}) => {
  const linkClass = ({ isActive }) =>
    `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
      isActive
        ? "bg-[#E11D48] text-white shadow-[0_6px_18px_rgba(225,29,72,0.3)]"
        : "text-zinc-400 hover:text-white hover:bg-white/[0.06]"
    } ${collapsed ? "lg:justify-center lg:px-2.5" : ""}`;

  const NavContent = ({ isMobileDrawer = false }) => (
    <div className="flex flex-col h-full">
      {/* Brand Row */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-white/[0.08] shrink-0">
        <Link
          to="/admin"
          onClick={onCloseMobile}
          className={`flex items-center gap-2.5 min-w-0 ${
            collapsed && !isMobileDrawer ? "lg:justify-center lg:w-full" : ""
          }`}
        >
          <span className="w-8 h-8 rounded-xl bg-[#E11D48] flex items-center justify-center text-white shrink-0">
            <LuClapperboard className="w-4 h-4" />
          </span>
          {(!collapsed || isMobileDrawer) && (
            <span className="font-heading font-bold text-base text-white truncate">
              Quick<span className="text-[#E11D48]">Admin</span>
            </span>
          )}
        </Link>

        {isMobileDrawer ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation drawer"
            className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
          >
            <LuX className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden lg:flex p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
          >
            {collapsed ? (
              <LuPanelLeftOpen className="w-4 h-4" />
            ) : (
              <LuPanelLeftClose className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      {/* Links */}
      <nav aria-label="Admin navigation" className="flex-1 p-3 space-y-1.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onCloseMobile}
              title={collapsed && !isMobileDrawer ? item.label : undefined}
              className={linkClass}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {(!collapsed || isMobileDrawer) && <span>{item.label}</span>}
            </NavLink>
          );
        })}
      </nav>

      {/* Bottom Return Link */}
      <div className="p-3 border-t border-white/[0.08]">
        <Link
          to="/"
          onClick={onCloseMobile}
          title={collapsed && !isMobileDrawer ? "Back to Storefront" : undefined}
          className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors ${
            collapsed && !isMobileDrawer ? "lg:justify-center lg:px-2.5" : ""
          }`}
        >
          <LuArrowLeft className="w-4 h-4 shrink-0" />
          {(!collapsed || isMobileDrawer) && <span>Back to Storefront</span>}
        </Link>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-[#15151C] border-r border-white/[0.08] transition-all duration-200 ${
          collapsed ? "w-20" : "w-64"
        }`}
      >
        <NavContent />
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside
            aria-label="Mobile admin menu"
            className="relative z-10 w-64 max-w-[80vw] bg-[#15151C] border-r border-white/10 h-full shadow-2xl"
          >
            <NavContent isMobileDrawer />
          </aside>
        </div>
      )}
    </>
  );
};

export default Sidebar;
