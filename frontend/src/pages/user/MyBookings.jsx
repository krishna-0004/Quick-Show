import React, { useEffect, useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import {
  LuCalendar,
  LuClock,
  LuQrCode,
  LuTicket,
  LuTrash2,
} from "react-icons/lu";
import { api } from "../../utils/axios";
import { useAuth } from "../../context/AuthContext";
import Card from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import Modal from "../../components/ui/Modal";
import StateMessage from "../../components/ui/StateMessage";
import { SkeletonBlock } from "../../components/ui/Skeleton";
import { useDocumentTitle } from "../../utils/useDocumentTitle";

// Deterministic decorative QR matrix derived from booking ID for scannable pass visual
const TicketQrMatrix = ({ code }) => {
  const cells = useMemo(() => {
    const str = String(code || "QUICKSHOW");
    const size = 9;
    const grid = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const isFinder =
          (r < 3 && c < 3) || (r < 3 && c >= size - 3) || (r >= size - 3 && c < 3);
        const charVal = str.charCodeAt((r * size + c) % str.length) || 7;
        const filled = isFinder ? true : (charVal + r * 3 + c * 5) % 2 === 0;
        grid.push({ r, c, filled });
      }
    }
    return grid;
  }, [code]);

  return (
    <div className="p-2.5 rounded-xl bg-white inline-flex flex-col items-center gap-1 shadow-md">
      <svg
        viewBox="0 0 9 9"
        className="w-20 h-20"
        role="img"
        aria-label={`Ticket QR for booking ${code}`}
      >
        {cells.map(
          (cell) =>
            cell.filled && (
              <rect
                key={`${cell.r}-${cell.c}`}
                x={cell.c}
                y={cell.r}
                width={0.92}
                height={0.92}
                rx={0.12}
                fill="#0B0B0F"
              />
            )
        )}
      </svg>
      <span className="font-mono text-[9px] font-semibold text-zinc-800 tracking-wider">
        {String(code).slice(-8).toUpperCase()}
      </span>
    </div>
  );
};

const MyBookings = () => {
  useDocumentTitle(
    "My Bookings",
    "View your confirmed cinema tickets, QR entry passes, and booking history."
  );
  const { user, loading } = useAuth();
  const [bookings, setBookings] = useState([]);
  const [fetching, setFetching] = useState(true);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    const fetchBookings = async () => {
      if (!user) return;
      setFetching(true);
      try {
        const { data } = await api.get("/booking/my");
        setBookings(data.bookings || []);
      } catch {
        toast.error("Failed to fetch your bookings.");
      } finally {
        setFetching(false);
      }
    };
    fetchBookings();
  }, [user]);

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      const { data } = await api.post(`/booking/cancel/${cancelTarget._id}`);
      toast.success(data.message || "Booking cancelled.");
      setBookings((prev) => prev.filter((b) => b._id !== cancelTarget._id));
      setCancelTarget(null);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Unable to cancel booking.");
    } finally {
      setCancelling(false);
    }
  };

  if (loading || fetching) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-4">
        <SkeletonBlock className="h-10 w-56" />
        <SkeletonBlock className="h-44 rounded-2xl" />
        <SkeletonBlock className="h-44 rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-16 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-[#E11D48]">
            Digital Passes
          </span>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-white mt-0.5">
            My Bookings
          </h1>
        </div>
        <Link to="/">
          <Button variant="secondary" size="sm">
            <LuTicket className="w-4 h-4" />
            Book Another Show
          </Button>
        </Link>
      </div>

      {bookings.length === 0 ? (
        <StateMessage
          variant="empty"
          title="No bookings yet"
          description="Your confirmed movie tickets and QR passes will appear here."
          actionLabel="Browse Movies"
          onAction={() => {
            window.location.href = "/";
          }}
        />
      ) : (
        <div className="space-y-4">
          {bookings.map((b) => {
            const schedule = b.scheduleId;
            if (!schedule) return null;

            const showTime = new Date(schedule.showDateTime);
            const diffHours = (showTime - new Date()) / (1000 * 60 * 60);
            const canCancel = diffHours >= 4;

            return (
              <Card
                key={b._id}
                className="overflow-hidden flex flex-col md:flex-row items-stretch"
              >
                {/* Main Pass Details */}
                <div className="flex-1 p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#E11D48]">
                        QuickShow Ticket
                      </p>
                      <h2 className="font-heading text-xl font-bold text-white mt-0.5">
                        {schedule.movieId?.title || "Movie Ticket"}
                      </h2>
                    </div>

                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-medium capitalize border ${
                        b.category === "prime"
                          ? "bg-[#F5B83D]/15 border-[#F5B83D]/40 text-[#F5B83D]"
                          : "bg-white/[0.06] border-white/10 text-zinc-200"
                      }`}
                    >
                      {b.category}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <p className="text-zinc-500 flex items-center gap-1">
                        <LuCalendar className="w-3.5 h-3.5" /> Date
                      </p>
                      <p className="text-zinc-200 font-medium mt-0.5">
                        {showTime.toLocaleDateString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-zinc-500 flex items-center gap-1">
                        <LuClock className="w-3.5 h-3.5" /> Time
                      </p>
                      <p className="text-zinc-200 font-medium mt-0.5">
                        {showTime.toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                    <div>
                      <p className="text-zinc-500">Seats</p>
                      <p className="text-white font-semibold mt-0.5">
                        {Array.isArray(b.seats) ? b.seats.join(", ") : ""}
                      </p>
                    </div>
                    <div>
                      <p className="text-zinc-500">Paid</p>
                      <p className="text-white font-semibold mt-0.5 tabular-nums">
                        ₹{b.amountPaid || b.amountExpected || 0}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.06]">
                    <span className="text-xs text-zinc-500 font-mono">
                      Ref: {b._id}
                    </span>

                    {canCancel ? (
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => setCancelTarget(b)}
                      >
                        <LuTrash2 className="w-3.5 h-3.5" />
                        Cancel Booking
                      </Button>
                    ) : (
                      <span className="text-xs text-zinc-500">
                        Cancellation closed within 4h of showtime
                      </span>
                    )}
                  </div>
                </div>

                {/* Perforated Ticket Stub with QR */}
                <div className="md:w-44 bg-[#0B0B0F]/60 border-t md:border-t-0 md:border-l border-dashed border-white/15 p-5 flex flex-col items-center justify-center gap-2 shrink-0">
                  <TicketQrMatrix code={b._id} />
                  <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
                    <LuQrCode className="w-3.5 h-3.5" />
                    Entry Pass
                  </span>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={Boolean(cancelTarget)}
        onClose={() => !cancelling && setCancelTarget(null)}
        title="Cancel Booking"
        maxWidth="max-w-md"
      >
        <div className="space-y-5">
          <p className="text-sm text-zinc-300">
            Cancel your booking for{" "}
            <strong className="text-white">
              {cancelTarget?.scheduleId?.movieId?.title || "this movie"}
            </strong>{" "}
            and release seats{" "}
            <strong className="text-white">
              {cancelTarget?.seats?.join(", ")}
            </strong>
            ?
          </p>
          <div className="flex justify-end gap-3">
            <Button
              variant="ghost"
              disabled={cancelling}
              onClick={() => setCancelTarget(null)}
            >
              Keep Ticket
            </Button>
            <Button
              variant="danger"
              disabled={cancelling}
              onClick={confirmCancel}
            >
              {cancelling ? "Cancelling..." : "Confirm Cancel"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default MyBookings;
