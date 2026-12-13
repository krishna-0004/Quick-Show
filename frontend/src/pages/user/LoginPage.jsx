import React from "react";
import { Link, useLocation } from "react-router-dom";
import {
  LuArrowLeft,
  LuClapperboard,
  LuLock,
  LuLogIn,
  LuShield,
  LuTicket,
} from "react-icons/lu";
import { useAuth } from "../../context/AuthContext";
import Card from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import { useDocumentTitle } from "../../utils/useDocumentTitle";

const LoginPage = () => {
  useDocumentTitle("Sign In", "Sign in with Google to book seats and manage your QuickShow tickets.");
  const { user, isAdmin } = useAuth();
  const location = useLocation();
  const redirectFrom = location.state?.from;
  const googleAuthHref = `${import.meta.env.VITE_API_URL || ""}/api/auth/google`;

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <Card className="p-7 sm:p-8 space-y-6">
        <div className="text-center space-y-3">
          <span className="w-12 h-12 rounded-2xl bg-[#E11D48] text-white flex items-center justify-center mx-auto shadow-[0_8px_24px_rgba(225,29,72,0.35)]">
            <LuClapperboard className="w-6 h-6" />
          </span>
          <h1 className="font-heading text-2xl font-bold text-white">
            {user ? "Signed In" : "Sign in to QuickShow"}
          </h1>
          <p className="text-sm text-zinc-400">
            {user
              ? `Signed in as ${user.email || user.name}.`
              : redirectFrom
              ? "Sign in with Google to continue to your destination."
              : "Access seat locking, instant checkout, and your QR tickets."}
          </p>
        </div>

        {user ? (
          <div className="space-y-2.5">
            <Link to="/" className="block">
              <Button className="w-full">Browse Movies</Button>
            </Link>
            <Link to="/my-bookings" className="block">
              <Button variant="secondary" className="w-full">
                <LuTicket className="w-4 h-4" />
                My Bookings
              </Button>
            </Link>
            {isAdmin?.() && (
              <Link to="/admin" className="block">
                <Button variant="secondary" className="w-full">
                  <LuShield className="w-4 h-4 text-[#E11D48]" />
                  Open Admin Console
                </Button>
              </Link>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <a href={googleAuthHref} className="block">
              <Button size="lg" className="w-full">
                <LuLogIn className="w-4 h-4" />
                Continue with Google
              </Button>
            </a>

            <div className="flex items-start gap-2.5 px-3.5 py-3 rounded-xl bg-[#0B0B0F] border border-white/[0.06] text-xs text-zinc-400">
              <LuLock className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
              <span>
                Sessions use in-memory access tokens and secure HTTP-only refresh cookies.
              </span>
            </div>

            <Link
              to="/"
              className="inline-flex items-center justify-center gap-2 w-full text-xs text-zinc-400 hover:text-white transition-colors pt-1"
            >
              <LuArrowLeft className="w-3.5 h-3.5" />
              Back to Home
            </Link>
          </div>
        )}
      </Card>
    </div>
  );
};

export default LoginPage;
