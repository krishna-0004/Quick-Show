import React, { useState } from "react";
import { Link } from "react-router-dom";
import emailjs from "@emailjs/browser";
import {
  LuChevronDown,
  LuCircleAlert,
  LuCircleCheck,
  LuClock,
  LuMail,
  LuMapPin,
  LuPhone,
  LuRefreshCw,
  LuSend,
  LuTicket,
} from "react-icons/lu";
import Card from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { useDocumentTitle } from "../../utils/useDocumentTitle";

const FAQS = [
  {
    q: "How long are my selected seats held before checkout?",
    a: "Once you click Hold Seats, your seats are reserved for the active timer window (default 5 minutes). If the timer expires before payment finishes, the hold is released automatically.",
  },
  {
    q: "Can I cancel a confirmed booking?",
    a: "Confirmed bookings can be cancelled from the My Bookings page up to 4 hours before the scheduled showtime, automatically releasing your seats.",
  },
  {
    q: "What happens if payment completes right after my hold expires?",
    a: "QuickShow checks seat availability atomically when confirming payment. You are never double-booked, and any late payment is flagged for refund handling.",
  },
  {
    q: "Where do I find my entry ticket?",
    a: "Every confirmed booking appears in My Bookings with its booking reference, seat numbers, showtime, and scannable QR code.",
  },
];

const Contact = () => {
  useDocumentTitle(
    "Contact Support",
    "Get support for bookings, seat holds, and cancellations on QuickShow."
  );
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    message: "",
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [status, setStatus] = useState({ type: "idle", message: "" });
  const [isSending, setIsSending] = useState(false);
  const [openFaq, setOpenFaq] = useState(0);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: "" }));
    }
  };

  const validate = () => {
    const errors = {};
    if (formData.name.trim().length < 2) {
      errors.name = "Please enter your name (at least 2 characters).";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      errors.email = "Please enter a valid email address.";
    }
    if (formData.message.trim().length < 10) {
      errors.message = "Please describe your question (at least 10 characters).";
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatus({ type: "idle", message: "" });
    if (!validate()) return;

    const serviceId = import.meta.env.VITE_EMAILJS_SERVICE_ID;
    const templateId = import.meta.env.VITE_EMAILJS_TEMPLATE_ID;
    const publicKey = import.meta.env.VITE_EMAILJS_PUBLIC_KEY;

    if (!serviceId || !templateId || !publicKey) {
      setStatus({
        type: "error",
        message:
          "Email service environment variables are not configured. Please email support@quickshow.local directly.",
      });
      return;
    }

    setIsSending(true);
    try {
      await emailjs.sendForm(serviceId, templateId, e.target, publicKey);
      setStatus({
        type: "success",
        message: "Your message was sent. Our support team will reply soon.",
      });
      setFormData({ name: "", email: "", message: "" });
    } catch (err) {
      setStatus({
        type: "error",
        message:
          err?.text || "Unable to send your message right now. Please try again.",
      });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-16 space-y-12">
      {/* Header */}
      <div className="max-w-2xl space-y-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#E11D48]">
          Support
        </span>
        <h1 className="font-heading text-3xl sm:text-4xl font-bold text-white tracking-tight">
          Contact QuickShow
        </h1>
        <p className="text-sm sm:text-base text-zinc-400">
          Need help with a booking, seat hold, or cancellation? Send us a note or check the answers below.
        </p>
      </div>

      {/* Two Columns: Details + Form */}
      <div className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-6 items-start">
        {/* Left Details Column */}
        <div className="space-y-4">
          <Card className="p-6 space-y-5">
            <h2 className="font-heading text-lg font-semibold text-white">
              Support Channels
            </h2>

            <div className="space-y-4 text-sm">
              <div className="flex items-start gap-3.5">
                <span className="w-10 h-10 rounded-xl bg-[#E11D48]/15 border border-[#E11D48]/30 flex items-center justify-center text-[#E11D48] shrink-0">
                  <LuMail className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-xs uppercase tracking-wider text-zinc-500">
                    Email
                  </p>
                  <p className="text-zinc-200 font-medium">
                    support@quickshow.local
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <span className="w-10 h-10 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-zinc-300 shrink-0">
                  <LuPhone className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-xs uppercase tracking-wider text-zinc-500">
                    Box Office Desk
                  </p>
                  <p className="text-zinc-200 font-medium">+91 80000 00000</p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <span className="w-10 h-10 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-zinc-300 shrink-0">
                  <LuClock className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-xs uppercase tracking-wider text-zinc-500">
                    Hours
                  </p>
                  <p className="text-zinc-200 font-medium">
                    Daily, 9:00 AM – 11:00 PM IST
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <span className="w-10 h-10 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-zinc-300 shrink-0">
                  <LuMapPin className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-xs uppercase tracking-wider text-zinc-500">
                    Operations
                  </p>
                  <p className="text-zinc-200 font-medium">
                    QuickShow Digital Cinema Network
                  </p>
                </div>
              </div>
            </div>
          </Card>

          <Card className="p-5 flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <p className="font-heading text-sm font-semibold text-white">
                Managing a ticket?
              </p>
              <p className="text-xs text-zinc-400">
                View QR passes or cancel eligible bookings directly.
              </p>
            </div>
            <Link to="/my-bookings" className="shrink-0">
              <Button variant="secondary" size="sm">
                <LuTicket className="w-4 h-4" />
                Bookings
              </Button>
            </Link>
          </Card>
        </div>

        {/* Right Form Column */}
        <Card className="p-6 sm:p-8">
          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <h2 className="font-heading text-xl font-semibold text-white">
              Send a Message
            </h2>

            {status.type === "success" && (
              <div
                role="status"
                className="flex items-start gap-3 p-4 rounded-xl bg-emerald-500/12 border border-emerald-500/30 text-sm text-emerald-200"
              >
                <LuCircleCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <span>{status.message}</span>
              </div>
            )}

            {status.type === "error" && (
              <div
                role="alert"
                className="flex items-start gap-3 p-4 rounded-xl bg-rose-500/12 border border-rose-500/30 text-sm text-rose-200"
              >
                <LuCircleAlert className="w-5 h-5 text-[#E11D48] shrink-0 mt-0.5" />
                <span>{status.message}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                id="contact-name"
                name="name"
                label="Your Name"
                placeholder="Jane Doe"
                value={formData.name}
                onChange={handleChange}
                error={fieldErrors.name}
                required
              />
              <Input
                id="contact-email"
                name="email"
                type="email"
                label="Email Address"
                placeholder="you@example.com"
                value={formData.email}
                onChange={handleChange}
                error={fieldErrors.email}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="contact-message"
                className="block text-xs font-medium text-zinc-400 uppercase tracking-wider"
              >
                Message
              </label>
              <textarea
                id="contact-message"
                name="message"
                rows={5}
                placeholder="Include booking ID or showtime details if applicable..."
                value={formData.message}
                onChange={handleChange}
                required
                className="w-full bg-[#15151C] text-sm text-zinc-100 placeholder:text-zinc-500 border border-white/10 rounded-xl p-3.5 transition-colors hover:border-white/20 focus:border-[#E11D48] focus:outline-none resize-y"
              />
              {fieldErrors.message && (
                <p className="text-xs text-rose-400">{fieldErrors.message}</p>
              )}
            </div>

            <Button type="submit" size="lg" disabled={isSending}>
              {isSending ? (
                <>
                  <LuRefreshCw className="w-4 h-4 animate-spin" />
                  Sending...
                </>
              ) : (
                <>
                  <LuSend className="w-4 h-4" />
                  Send Message
                </>
              )}
            </Button>
          </form>
        </Card>
      </div>

      {/* FAQ Accordion */}
      <section aria-label="Frequently Asked Questions" className="space-y-5">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-[#E11D48]">
            FAQ
          </span>
          <h2 className="font-heading text-2xl font-bold text-white mt-1">
            Common Questions
          </h2>
        </div>

        <div className="space-y-3">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <Card key={item.q} className="overflow-hidden">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                  className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left cursor-pointer hover:bg-white/[0.02] transition-colors"
                >
                  <span className="font-heading font-semibold text-sm sm:text-base text-white">
                    {item.q}
                  </span>
                  <LuChevronDown
                    className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform duration-200 ${
                      isOpen ? "rotate-180 text-[#E11D48]" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 pt-1 text-sm text-zinc-400 leading-relaxed border-t border-white/[0.06]">
                    {item.a}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export default Contact;
