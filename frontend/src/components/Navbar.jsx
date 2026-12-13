import React, { useState, useEffect, useRef } from "react";
import {
  NavLink,
  Link,
  useNavigate,
  useLocation,
  useSearchParams,
} from "react-router-dom";
import {
  LuClapperboard,
  LuHouse,
  LuInfo,
  LuLogIn,
  LuLogOut,
  LuMail,
  LuSearch,
  LuShield,
  LuTicket,
  LuUser,
  LuX,
  LuChevronDown,
} from "react-icons/lu";
import { useAuth } from "../context/AuthContext";

const Navbar = () => {
  const { user, logout, isAdmin } = useAuth();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQuery = searchParams.get("q") || "";
  const [searchTerm, setSearchTerm] = useState(urlQuery);

  const menuRef = useRef(null);

  useEffect(() => {
    setSearchTerm(urlQuery);
  }, [urlQuery]);

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.picture]);

  useEffect(() => {
    setDropdownOpen(false);
    setMobileSearchOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!dropdownOpen) return;
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === "Escape") setDropdownOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [dropdownOpen]);

  const applySearch = (value) => {
    const trimmed = value.trim();
    if (location.pathname === "/") {
      const next = new URLSearchParams(searchParams);
      if (trimmed) next.set("q", trimmed);
      else next.delete("q");
      setSearchParams(next, { replace: true });
    } else {
      navigate(trimmed ? `/?q=${encodeURIComponent(trimmed)}` : "/");
    }
  };

  const handleSearchChange = (e) => {
    const val = e.target.value;
    setSearchTerm(val);
    if (location.pathname === "/") {
      const next = new URLSearchParams(searchParams);
      if (val.trim()) next.set("q", val.trim());
      else next.delete("q");
      setSearchParams(next, { replace: true });
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    applySearch(searchTerm);
    setMobileSearchOpen(false);
  };

  const handleClearSearch = () => {
    setSearchTerm("");
    applySearch("");
  };

  const handleLogout = async () => {
    await logout();
    setDropdownOpen(false);
    navigate("/login");
  };

  const googleAuthHref = `${import.meta.env.VITE_API_URL || ""}/api/auth/google`;

  const desktopLinkClass = ({ isActive }) =>
    `px-2.5 lg:px-3 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-colors ${
      isActive
        ? "text-white bg-white/[0.08]"
        : "text-zinc-400 hover:text-white hover:bg-white/[0.04]"
    }`;

  const mobileTabClass = ({ isActive }) =>
    `flex flex-col items-center justify-center gap-1 flex-1 py-2 text-[11px] font-medium transition-colors ${
      isActive ? "text-[#E11D48]" : "text-zinc-400 hover:text-zinc-200"
    }`;

  return (
    <>
      <header className="sticky top-0 z-40 bg-[#0B0B0F]/85 backdrop-blur-xl border-b border-white/[0.08]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          {/* Brand */}
          <Link
            to="/"
            className="flex items-center gap-2.5 shrink-0 group"
            aria-label="QuickShow Home"
          >
            <span className="w-9 h-9 rounded-xl bg-[#E11D48] flex items-center justify-center text-white shadow-[0_6px_20px_rgba(225,29,72,0.35)] group-hover:bg-[#BE123C] transition-colors">
              <LuClapperboard className="w-5 h-5" />
            </span>
            <span className="font-heading font-bold text-lg sm:text-xl tracking-tight text-white">
              Quick<span className="text-[#E11D48]">Show</span>
            </span>
          </Link>

          {/* Desktop Navigation */}
          <nav
            aria-label="Main navigation"
            className="hidden md:flex items-center gap-0.5 lg:gap-1.5"
          >
            <NavLink to="/" end className={desktopLinkClass}>
              Home
            </NavLink>
            <NavLink to="/my-bookings" className={desktopLinkClass}>
              My Bookings
            </NavLink>
            <NavLink to="/about" className={desktopLinkClass}>
              About
            </NavLink>
            <NavLink to="/contact" className={desktopLinkClass}>
              Contact
            </NavLink>
            {isAdmin?.() && (
              <NavLink to="/admin" className={desktopLinkClass}>
                Admin
              </NavLink>
            )}
          </nav>

          {/* Desktop Search + Auth */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <form
              onSubmit={handleSearchSubmit}
              className="hidden lg:flex items-center relative w-52 xl:w-64"
              role="search"
            >
              <LuSearch
                aria-hidden="true"
                className="w-4 h-4 text-zinc-400 absolute left-3 pointer-events-none"
              />
              <input
                type="search"
                value={searchTerm}
                onChange={handleSearchChange}
                placeholder="Search movies..."
                aria-label="Search movies"
                className="w-full bg-[#15151C] text-sm text-zinc-100 placeholder:text-zinc-500 border border-white/10 rounded-xl py-2 pl-9 pr-8 focus:border-[#E11D48] focus:outline-none transition-colors"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  aria-label="Clear search"
                  className="absolute right-2.5 text-zinc-400 hover:text-white cursor-pointer"
                >
                  <LuX className="w-3.5 h-3.5" />
                </button>
              )}
            </form>

            {/* Compact Search Toggle (< lg) */}
            <button
              type="button"
              onClick={() => setMobileSearchOpen((v) => !v)}
              aria-label={mobileSearchOpen ? "Close search" : "Search movies"}
              aria-expanded={mobileSearchOpen}
              className="lg:hidden p-2.5 rounded-xl bg-[#15151C] border border-white/10 text-zinc-300 hover:text-white cursor-pointer"
            >
              {mobileSearchOpen ? (
                <LuX className="w-4 h-4" />
              ) : (
                <LuSearch className="w-4 h-4" />
              )}
            </button>

            {/* Profile / Sign In */}
            {user ? (
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setDropdownOpen((v) => !v)}
                  aria-expanded={dropdownOpen}
                  aria-haspopup="menu"
                  aria-label="Open profile menu"
                  className="flex items-center gap-2 pl-1.5 pr-2.5 py-1.5 rounded-full bg-[#15151C] hover:bg-[#1D1D27] border border-white/10 transition-colors cursor-pointer"
                >
                  {user.picture && !avatarFailed ? (
                    <img
                      src={user.picture}
                      alt={user.name || "User profile"}
                      onError={() => setAvatarFailed(true)}
                      className="w-7 h-7 rounded-full object-cover bg-zinc-800"
                    />
                  ) : (
                    <span className="w-7 h-7 rounded-full bg-[#E11D48]/20 text-[#E11D48] flex items-center justify-center">
                      <LuUser className="w-4 h-4" />
                    </span>
                  )}
                  <span className="hidden sm:inline text-xs font-medium text-zinc-200 max-w-[100px] truncate">
                    {user.name?.split(" ")[0] || "Account"}
                  </span>
                  <LuChevronDown
                    aria-hidden="true"
                    className={`w-3.5 h-3.5 text-zinc-400 transition-transform ${
                      dropdownOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {dropdownOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-56 rounded-2xl bg-[#15151C] border border-white/10 shadow-2xl py-2 animate-fade-up z-50"
                  >
                    <div className="px-4 py-2.5 border-b border-white/[0.08]">
                      <p className="text-sm font-medium text-white truncate">
                        {user.name}
                      </p>
                      {user.email && (
                        <p className="text-xs text-zinc-400 truncate mt-0.5">
                          {user.email}
                        </p>
                      )}
                    </div>

                    <div className="p-1.5 space-y-0.5">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setDropdownOpen(false);
                          navigate("/my-bookings");
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-zinc-200 hover:bg-white/[0.06] cursor-pointer text-left"
                      >
                        <LuTicket className="w-4 h-4 text-zinc-400" />
                        My Bookings
                      </button>

                      {isAdmin?.() && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setDropdownOpen(false);
                            navigate("/admin");
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-zinc-200 hover:bg-white/[0.06] cursor-pointer text-left"
                        >
                          <LuShield className="w-4 h-4 text-[#E11D48]" />
                          Admin Dashboard
                        </button>
                      )}

                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-rose-400 hover:bg-rose-500/10 cursor-pointer text-left"
                      >
                        <LuLogOut className="w-4 h-4" />
                        Sign Out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <a
                href={googleAuthHref}
                className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs sm:text-sm font-medium whitespace-nowrap transition-colors shadow-[0_6px_18px_rgba(225,29,72,0.28)]"
              >
                <LuLogIn className="w-4 h-4" />
                <span>Sign In</span>
              </a>
            )}
          </div>
        </div>

        {/* Expandable Search Bar (< lg) */}
        {mobileSearchOpen && (
          <div className="lg:hidden border-t border-white/[0.08] px-4 py-3 bg-[#0B0B0F]">
            <form onSubmit={handleSearchSubmit} className="relative flex items-center">
              <LuSearch
                aria-hidden="true"
                className="w-4 h-4 text-zinc-400 absolute left-3.5 pointer-events-none"
              />
              <input
                type="search"
                autoFocus
                value={searchTerm}
                onChange={handleSearchChange}
                placeholder="Search title, genre, language..."
                aria-label="Search movies"
                className="w-full bg-[#15151C] text-sm text-zinc-100 placeholder:text-zinc-500 border border-white/10 rounded-xl py-2.5 pl-10 pr-10 focus:border-[#E11D48] focus:outline-none"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  aria-label="Clear search"
                  className="absolute right-3 text-zinc-400 hover:text-white cursor-pointer"
                >
                  <LuX className="w-4 h-4" />
                </button>
              )}
            </form>
          </div>
        )}
      </header>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0B0B0F]/95 backdrop-blur-xl border-t border-white/[0.08] flex items-center justify-around px-2 py-1"
      >
        <NavLink to="/" end className={mobileTabClass}>
          <LuHouse className="w-5 h-5" />
          <span>Home</span>
        </NavLink>
        <NavLink to="/my-bookings" className={mobileTabClass}>
          <LuTicket className="w-5 h-5" />
          <span>Bookings</span>
        </NavLink>
        <NavLink to="/about" className={mobileTabClass}>
          <LuInfo className="w-5 h-5" />
          <span>About</span>
        </NavLink>
        {isAdmin?.() ? (
          <NavLink to="/admin" className={mobileTabClass}>
            <LuShield className="w-5 h-5" />
            <span>Admin</span>
          </NavLink>
        ) : (
          <NavLink to="/contact" className={mobileTabClass}>
            <LuMail className="w-5 h-5" />
            <span>Contact</span>
          </NavLink>
        )}
      </nav>
    </>
  );
};

export default Navbar;
