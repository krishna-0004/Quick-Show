import React from "react";
import { Link } from "react-router-dom";
import {
  LuArmchair,
  LuArrowRight,
  LuCalendar,
  LuClapperboard,
  LuCreditCard,
  LuLock,
  LuShieldCheck,
  LuSparkles,
  LuTicket,
  LuTicketCheck,
} from "react-icons/lu";
import Card from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import { useDocumentTitle } from "../../utils/useDocumentTitle";

const STEPS = [
  {
    step: "01",
    title: "Pick a Showtime",
    description:
      "Browse Now Showing titles, compare show dates and timings, and inspect live seat counts before committing.",
    icon: LuCalendar,
  },
  {
    step: "02",
    title: "Hold Seats in Real Time",
    description:
      "Choose Prime or Classic seats from an interactive theater map backed by timed atomic Redis seat locks.",
    icon: LuArmchair,
  },
  {
    step: "03",
    title: "Pay & Enter Theater",
    description:
      "Complete verified Razorpay checkout with webhook protection and access your digital ticket in My Bookings.",
    icon: LuTicketCheck,
  },
];

const FEATURES = [
  {
    title: "Atomic Seat Locking",
    description:
      "Redis locks and MongoDB transactional updates work together so two viewers never book the same seat.",
    icon: LuLock,
  },
  {
    title: "Verified Checkout",
    description:
      "HMAC signature checks, amount verification, and idempotent payment handling keep every order consistent.",
    icon: LuShieldCheck,
  },
  {
    title: "Lazy-Loaded Payments",
    description:
      "Razorpay loads only at checkout, keeping the browsing and seat-selection experience lightweight and fast.",
    icon: LuCreditCard,
  },
  {
    title: "Clutter-Free Layout",
    description:
      "High-contrast dark cinema surfaces, clear tier differentiation, and accessible controls across mobile and desktop.",
    icon: LuSparkles,
  },
];

const TECH_STACK = [
  { name: "React 19 & Vite", role: "Fast SPA routing & code-split bundles" },
  { name: "Tailwind CSS v4", role: "Consistent dark design tokens" },
  { name: "Node.js & Express", role: "Validated REST API & rate limiting" },
  { name: "MongoDB Atlas", role: "Indexed collections & ACID transactions" },
  { name: "Redis Cloud", role: "Timed seat holds & versioned read cache" },
  { name: "Razorpay & OAuth", role: "Google sign-in & verified payments" },
];

const AboutUs = () => {
  useDocumentTitle(
    "About QuickShow",
    "Learn how QuickShow delivers real-time atomic seat locking and instant digital cinema passes."
  );
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-16 space-y-14">
      {/* Hero */}
      <section className="relative rounded-3xl overflow-hidden bg-[#15151C] border border-white/[0.08] px-6 py-12 sm:px-12 sm:py-16 shadow-[0_24px_80px_rgba(0,0,0,0.5)]">
        <div
          aria-hidden="true"
          className="absolute -top-24 -right-24 w-80 h-80 rounded-full bg-[#E11D48]/15 blur-3xl pointer-events-none"
        />
        <div className="relative z-10 max-w-3xl space-y-5">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E11D48]/15 border border-[#E11D48]/35 text-xs font-medium text-rose-200">
            <LuClapperboard className="w-3.5 h-3.5 text-[#E11D48]" />
            About QuickShow
          </span>
          <h1 className="font-heading text-3xl sm:text-5xl font-bold text-white tracking-tight leading-[1.08]">
            Cinema ticket booking designed for clarity, speed, and zero double-bookings.
          </h1>
          <p className="text-sm sm:text-base text-zinc-300 leading-relaxed max-w-2xl">
            QuickShow brings real-time seat availability, reversible showtime selection, and verified checkout together in one dark, distraction-free experience.
          </p>
          <div className="pt-2">
            <Link to="/">
              <Button size="lg">
                <LuTicket className="w-4 h-4" />
                Browse Movies
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Our Story */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#E11D48]">
            Our Story
          </span>
          <h2 className="font-heading text-2xl sm:text-3xl font-bold text-white mt-2">
            Built to fix the hardest parts of online ticketing
          </h2>
        </div>
        <Card className="lg:col-span-8 p-6 sm:p-8 space-y-4 text-sm sm:text-base text-zinc-300 leading-relaxed">
          <p>
            Most movie booking flows break down when traffic spikes: seats appear free after someone else already clicked them, showtime pickers trap users on dead-end screens, and payment failures leave holds stuck in limbo.
          </p>
          <p>
            QuickShow was engineered from the ground up to solve those failure modes cleanly. Every seat hold gets an automatic expiry timer, every booking confirmation runs inside a MongoDB transaction, and every screen stays focused on helping you pick great seats in seconds.
          </p>
        </Card>
      </section>

      {/* How Booking Works in 3 Steps */}
      <section className="space-y-6">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-[#E11D48]">
            How It Works
          </span>
          <h2 className="font-heading text-2xl sm:text-3xl font-bold text-white mt-1.5">
            From showtime to theater in three steps
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.step} className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="w-11 h-11 rounded-2xl bg-[#E11D48]/15 border border-[#E11D48]/30 flex items-center justify-center text-[#E11D48]">
                    <Icon className="w-5 h-5" />
                  </span>
                  <span className="font-heading text-2xl font-bold text-white/20">
                    {item.step}
                  </span>
                </div>
                <h3 className="font-heading text-lg font-semibold text-white">
                  {item.title}
                </h3>
                <p className="text-sm text-zinc-400 leading-relaxed">
                  {item.description}
                </p>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Feature Cards */}
      <section className="space-y-6">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-[#E11D48]">
            Core Capabilities
          </span>
          <h2 className="font-heading text-2xl sm:text-3xl font-bold text-white mt-1.5">
            Designed around reliability
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <Card key={feat.title} className="p-5 space-y-3">
                <span className="w-10 h-10 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-zinc-200">
                  <Icon className="w-5 h-5" />
                </span>
                <h3 className="font-heading text-base font-semibold text-white">
                  {feat.title}
                </h3>
                <p className="text-sm text-zinc-400 leading-relaxed">
                  {feat.description}
                </p>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Tech Highlights */}
      <section className="space-y-6">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-[#E11D48]">
            Architecture
          </span>
          <h2 className="font-heading text-2xl sm:text-3xl font-bold text-white mt-1.5">
            Tech highlights under the hood
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {TECH_STACK.map((item) => (
            <div
              key={item.name}
              className="rounded-2xl bg-[#15151C] border border-white/[0.08] px-5 py-4 flex flex-col justify-between gap-1"
            >
              <span className="font-heading font-semibold text-sm text-white">
                {item.name}
              </span>
              <span className="text-xs text-zinc-400">{item.role}</span>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <Card className="p-8 sm:p-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6 border-[#E11D48]/25 bg-gradient-to-r from-[#15151C] to-[#1A131A]">
        <div className="space-y-1.5 max-w-xl">
          <h2 className="font-heading text-2xl font-bold text-white">
            Ready to book your next show?
          </h2>
          <p className="text-sm text-zinc-400">
            Explore current screenings and lock your preferred seats in seconds.
          </p>
        </div>
        <Link to="/" className="shrink-0">
          <Button size="lg">
            Explore Now Showing
            <LuArrowRight className="w-4 h-4" />
          </Button>
        </Link>
      </Card>
    </div>
  );
};

export default AboutUs;
