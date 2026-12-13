import React from "react";
import { Link } from "react-router-dom";
import {
  LuClapperboard,
  LuFilm,
  LuGlobe,
  LuMail,
  LuPhone,
} from "react-icons/lu";

const Footer = () => {
  return (
    <footer className="bg-[#0B0B0F] border-t border-white/[0.08] mt-16 pb-20 md:pb-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Brand */}
          <div className="space-y-3">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-[#E11D48] flex items-center justify-center text-white">
                <LuClapperboard className="w-4 h-4" />
              </span>
              <span className="font-heading font-bold text-lg text-white">
                Quick<span className="text-[#E11D48]">Show</span>
              </span>
            </Link>
            <p className="text-sm text-zinc-400 max-w-xs leading-relaxed">
              Reserve real-time cinema seats with instant ticket confirmation and zero hassle.
            </p>
          </div>

          {/* Quick Links */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-300 mb-3">
              Explore
            </h3>
            <ul className="space-y-2 text-sm text-zinc-400">
              <li>
                <Link to="/" className="hover:text-white transition-colors">
                  Now Showing
                </Link>
              </li>
              <li>
                <Link
                  to="/my-bookings"
                  className="hover:text-white transition-colors"
                >
                  My Bookings
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-white transition-colors">
                  About QuickShow
                </Link>
              </li>
              <li>
                <Link
                  to="/contact"
                  className="hover:text-white transition-colors"
                >
                  Contact Support
                </Link>
              </li>
            </ul>
          </div>

          {/* Support / Channels */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-300 mb-3">
              Connect
            </h3>
            <div className="flex items-center gap-2.5">
              <Link
                to="/"
                aria-label="Browse shows"
                className="w-9 h-9 rounded-xl bg-[#15151C] border border-white/10 flex items-center justify-center text-zinc-300 hover:text-white hover:border-white/25 transition-colors"
              >
                <LuFilm className="w-4 h-4" />
              </Link>
              <Link
                to="/about"
                aria-label="About QuickShow"
                className="w-9 h-9 rounded-xl bg-[#15151C] border border-white/10 flex items-center justify-center text-zinc-300 hover:text-white hover:border-white/25 transition-colors"
              >
                <LuGlobe className="w-4 h-4" />
              </Link>
              <Link
                to="/contact"
                aria-label="Email support"
                className="w-9 h-9 rounded-xl bg-[#15151C] border border-white/10 flex items-center justify-center text-zinc-300 hover:text-white hover:border-white/25 transition-colors"
              >
                <LuMail className="w-4 h-4" />
              </Link>
              <Link
                to="/contact"
                aria-label="Call support"
                className="w-9 h-9 rounded-xl bg-[#15151C] border border-white/10 flex items-center justify-center text-zinc-300 hover:text-white hover:border-white/25 transition-colors"
              >
                <LuPhone className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-white/[0.06] flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-zinc-500">
          <p>© {new Date().getFullYear()} QuickShow. All rights reserved.</p>
          <p>Built for effortless cinema booking</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
