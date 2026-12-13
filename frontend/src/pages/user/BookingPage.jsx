import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { toast } from "react-toastify";
import {
  LuClock,
  LuCreditCard,
  LuExternalLink,
  LuLock,
  LuLogIn,
  LuRefreshCw,
  LuTicket,
  LuX,
} from "react-icons/lu";
import { api } from "../../utils/axios";
import { formatTo12Hour } from "../../utils/time";
import { getYouTubeEmbedUrl } from "../../utils/movieHelpers";
import { useDocumentTitle } from "../../utils/useDocumentTitle";
import { loadRazorpay } from "../../utils/loadRazorpay";
import { useAuth } from "../../context/AuthContext";

import MovieDetails from "../../components/MovieDetails";
import { DateSelector, TimeSelector } from "../../components/DateTimeSelector";
import SeatTypeSelector, {
  isPrimeCategory,
} from "../../components/SeatTypeSelector";
import SeatMap from "../../components/SeatMap";
import Card from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import Modal from "../../components/ui/Modal";
import StateMessage from "../../components/ui/StateMessage";
import { HeroSkeleton, SkeletonBlock } from "../../components/ui/Skeleton";

function formatCountdown(seconds) {
  const s = Math.max(0, Number(seconds) || 0);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function getScheduleTotalAvailable(schedule) {
  if (!Array.isArray(schedule?.seatCategories)) return 0;
  return schedule.seatCategories.reduce(
    (sum, cat) =>
      sum +
      (Array.isArray(cat.seats)
        ? cat.seats.filter((seat) => !seat.isBooked).length
        : 0),
    0
  );
}

const BookingPage = () => {
  const { movieId } = useParams();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();

  const [movie, setMovie] = useState(null);
  useDocumentTitle(
    movie?.title ? `Book ${movie.title}` : "Select Seats",
    movie?.title
      ? `Choose showtime and reserve seats live for ${movie.title} on QuickShow.`
      : "Select showtime and cinema seats on QuickShow."
  );
  const [schedules, setSchedules] = useState([]);
  const [loadingPage, setLoadingPage] = useState(true);
  const [fetchError, setFetchError] = useState(null);

  const [selectedDate, setSelectedDate] = useState(null);
  const [selectedTime, setSelectedTime] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [seatCategoriesMap, setSeatCategoriesMap] = useState(null);
  const [lockedSeatKeys, setLockedSeatKeys] = useState(() => new Set());

  const [selectedSeats, setSelectedSeats] = useState([]);
  const [bookingLock, setBookingLock] = useState(null);
  const [lockCountdown, setLockCountdown] = useState(0);
  const [lockingSeats, setLockingSeats] = useState(false);
  const [releasingLock, setReleasingLock] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState("idle");

  const [trailerMovie, setTrailerMovie] = useState(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [movieId]);

  const loadMovieAndSchedules = useCallback(async () => {
    setLoadingPage(true);
    setFetchError(null);
    try {
      const [movieRes, showRes] = await Promise.all([
        api.get(`/movie/${movieId}`),
        api.get("/show", { params: { movieId, limit: 50 } }),
      ]);

      if (!movieRes.data?.success || !movieRes.data?.movie) {
        setFetchError("Movie not found.");
        return;
      }

      setMovie(movieRes.data.movie);
      setSchedules(
        Array.isArray(showRes.data?.schedules) ? showRes.data.schedules : []
      );
    } catch (err) {
      setFetchError(
        err?.response?.data?.message ||
          "Unable to load showtimes for this movie."
      );
    } finally {
      setLoadingPage(false);
    }
  }, [movieId]);

  useEffect(() => {
    loadMovieAndSchedules();
  }, [loadMovieAndSchedules]);

  // Unique sorted show dates (YYYY-MM-DD)
  const availableDates = useMemo(() => {
    const set = new Set();
    for (const s of schedules) {
      if (s.date) {
        set.add(new Date(s.date).toISOString().slice(0, 10));
      }
    }
    return Array.from(set).sort();
  }, [schedules]);

  // Auto-select first date
  useEffect(() => {
    if (availableDates.length === 0) {
      setSelectedDate(null);
      return;
    }
    if (!selectedDate || !availableDates.includes(selectedDate)) {
      setSelectedDate(availableDates[0]);
    }
  }, [availableDates, selectedDate]);

  // Showtimes for chosen date
  const availableTimes = useMemo(() => {
    if (!selectedDate) return [];
    return schedules
      .filter(
        (s) =>
          s.date &&
          new Date(s.date).toISOString().slice(0, 10) === selectedDate
      )
      .sort((a, b) => String(a.startTime).localeCompare(String(b.startTime)));
  }, [schedules, selectedDate]);

  // Auto-select first open showtime on date change
  useEffect(() => {
    if (availableTimes.length === 0) {
      setSelectedTime(null);
      setSeatCategoriesMap(null);
      return;
    }
    if (!selectedTime || !availableTimes.some((t) => t._id === selectedTime)) {
      const firstOpen =
        availableTimes.find((t) => getScheduleTotalAvailable(t) > 0) ||
        availableTimes[0];
      setSelectedTime(firstOpen._id);
      setSelectedSeats([]);
    }
  }, [availableTimes, selectedTime]);

  // Fetch live schedule details + Redis held seats for selectedTime
  const refreshLiveShow = useCallback(async (scheduleId) => {
    if (!scheduleId) return;
    try {
      const { data } = await api.get(`/show/${scheduleId}`);
      if (data?.success && data.schedule) {
        setSeatCategoriesMap(data.schedule.seatCategories || []);
        setLockedSeatKeys(
          new Set(Array.isArray(data.lockedSeats) ? data.lockedSeats : [])
        );
      }
    } catch {
      const fallback = schedules.find((s) => s._id === scheduleId);
      if (fallback) {
        setSeatCategoriesMap(fallback.seatCategories || []);
      }
    }
  }, [schedules]);

  useEffect(() => {
    if (!selectedTime) return;
    const localMatch = schedules.find((s) => s._id === selectedTime);
    if (localMatch) {
      setSeatCategoriesMap(localMatch.seatCategories || []);
    }
    refreshLiveShow(selectedTime);
  }, [selectedTime, schedules, refreshLiveShow]);

  // Keep selectedCategory synchronized with active schedule categories
  useEffect(() => {
    if (!Array.isArray(seatCategoriesMap) || seatCategoriesMap.length === 0) {
      setSelectedCategory(null);
      return;
    }
    if (
      !selectedCategory ||
      !seatCategoriesMap.some((c) => c.type === selectedCategory)
    ) {
      setSelectedCategory(seatCategoriesMap[0].type);
      setSelectedSeats([]);
    }
  }, [seatCategoriesMap, selectedCategory]);

  // Accurate lock expiry countdown
  useEffect(() => {
    if (!bookingLock?.expiresAt) {
      setLockCountdown(0);
      return;
    }

    const tick = () => {
      const remaining = Math.max(
        0,
        Math.ceil((bookingLock.expiresAt - Date.now()) / 1000)
      );
      setLockCountdown(remaining);
      if (remaining <= 0) {
        setBookingLock(null);
        setSelectedSeats([]);
        setPaymentStatus("idle");
        toast.warning("Your seat hold expired. Please select seats again.");
        if (selectedTime) refreshLiveShow(selectedTime);
      }
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [bookingLock, selectedTime, refreshLiveShow]);

  const activeSchedule = useMemo(
    () => availableTimes.find((t) => t._id === selectedTime) || null,
    [availableTimes, selectedTime]
  );

  const activeCategoryObj = useMemo(
    () =>
      Array.isArray(seatCategoriesMap)
        ? seatCategoriesMap.find((c) => c.type === selectedCategory) || null
        : null,
    [seatCategoriesMap, selectedCategory]
  );

  const handleSelectDate = (dateStr) => {
    if (bookingLock || dateStr === selectedDate) return;
    setSelectedDate(dateStr);
    setSelectedTime(null);
    setSelectedSeats([]);
  };

  const handleSelectTime = (timeId) => {
    if (bookingLock || timeId === selectedTime) return;
    setSelectedTime(timeId);
    setSelectedSeats([]);
  };

  const handleSelectCategory = (catType) => {
    if (bookingLock || catType === selectedCategory) return;
    setSelectedCategory(catType);
    setSelectedSeats([]);
  };

  const toggleSeat = (seatNumber) => {
    if (bookingLock || !activeCategoryObj) return;
    const seatObj = activeCategoryObj.seats?.find(
      (s) => s.seatNumber === seatNumber
    );
    if (!seatObj || seatObj.isBooked) return;
    if (lockedSeatKeys.has(`${selectedCategory}:${seatNumber}`)) return;

    setSelectedSeats((prev) => {
      if (prev.includes(seatNumber)) {
        return prev.filter((s) => s !== seatNumber);
      }
      if (prev.length >= 20) {
        toast.info("You can select up to 20 seats per booking.");
        return prev;
      }
      return [...prev, seatNumber];
    });
  };

  const handleLockSeats = async () => {
    if (!user) {
      toast.info("Please sign in to hold seats.");
      return;
    }
    if (!selectedTime || !selectedCategory || selectedSeats.length === 0) {
      toast.info("Select at least 1 seat to continue.");
      return;
    }

    setLockingSeats(true);
    try {
      const { data } = await api.post("/booking/lock", {
        scheduleId: selectedTime,
        category: selectedCategory,
        seats: selectedSeats,
      });

      setBookingLock({
        bookingId: data.bookingId,
        amountExpected: data.amountExpected,
        expiresAt: Date.now() + Number(data.expiresInSec || 300) * 1000,
      });
      setLockCountdown(Number(data.expiresInSec || 300));
      toast.success("Seats held. Complete payment before the timer runs out.");
    } catch (err) {
      toast.error(
        err?.response?.data?.error ||
          err?.response?.data?.message ||
          "Selected seats are unavailable. Refreshing seat map."
      );
      setSelectedSeats([]);
      await refreshLiveShow(selectedTime);
    } finally {
      setLockingSeats(false);
    }
  };

  const handleReleaseHold = async () => {
    if (!bookingLock?.bookingId) return;
    setReleasingLock(true);
    try {
      await api.post(`/booking/cancel/${bookingLock.bookingId}`);
      toast.info("Seat hold released.");
    } catch {
      // Lock may already have expired cleanly on server
    } finally {
      setBookingLock(null);
      setSelectedSeats([]);
      setPaymentStatus("idle");
      setReleasingLock(false);
      if (selectedTime) await refreshLiveShow(selectedTime);
    }
  };

  const handlePayNow = async () => {
    if (!bookingLock?.bookingId) return;
    setPaymentStatus("pending");

    try {
      const Razorpay = await loadRazorpay();
      const { data } = await api.post("/payment/create-order", {
        bookingId: bookingLock.bookingId,
      });

      const options = {
        key: import.meta.env.VITE_RAZORPAY_KEY_ID,
        amount: data.order.amount,
        currency: data.order.currency,
        name: "QuickShow",
        description: movie?.title ? `${movie.title} Tickets` : "Movie Tickets",
        order_id: data.order.id,
        theme: { color: "#E11D48" },
        modal: {
          ondismiss: () => {
            setPaymentStatus("idle");
          },
        },
        handler: async (response) => {
          try {
            await api.post("/payment/confirm", {
              bookingId: bookingLock.bookingId,
              orderId: response.razorpay_order_id,
              paymentId: response.razorpay_payment_id,
              signature: response.razorpay_signature,
            });

            setPaymentStatus("success");
            setBookingLock(null);
            toast.success("Booking confirmed! Opening your tickets...");
            navigate("/my-bookings");
          } catch (confirmErr) {
            setPaymentStatus("failed");
            toast.error(
              confirmErr?.response?.data?.message ||
                "Payment succeeded, but booking confirmation failed. Contact support."
            );
          }
        },
      };

      const rzp = new Razorpay(options);
      rzp.on("payment.failed", () => {
        setPaymentStatus("failed");
        toast.error("Payment failed. Please try again.");
      });
      rzp.open();
    } catch (err) {
      setPaymentStatus("failed");
      toast.error(
        err?.response?.data?.message || "Unable to initiate payment. Try again."
      );
    }
  };

  const unitPrice = activeCategoryObj?.price || 0;
  const totalAmount = bookingLock
    ? bookingLock.amountExpected ?? unitPrice * selectedSeats.length
    : unitPrice * selectedSeats.length;
  const googleAuthHref = `${import.meta.env.VITE_API_URL || ""}/api/auth/google`;
  const embedUrl = trailerMovie
    ? getYouTubeEmbedUrl(trailerMovie.trailerUrl)
    : null;

  if (loadingPage || authLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        <HeroSkeleton />
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6">
          <SkeletonBlock className="h-96 rounded-2xl" />
          <SkeletonBlock className="h-72 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (fetchError || !movie) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10">
        <StateMessage
          variant="error"
          title="Could not open showtimes"
          description={fetchError || "Movie details are unavailable."}
          actionLabel="Try again"
          onAction={loadMovieAndSchedules}
        />
      </div>
    );
  }

  const SummaryContent = () => (
    <Card className="p-5 space-y-5">
      <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] pb-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Booking Summary
          </p>
          <h2 className="font-heading text-lg font-bold text-white truncate mt-0.5">
            {movie.title}
          </h2>
          {activeSchedule && selectedDate && (
            <p className="text-xs text-zinc-400 mt-1">
              {new Date(`${selectedDate}T00:00:00`).toLocaleDateString("en-IN", {
                weekday: "short",
                day: "numeric",
                month: "short",
              })}{" "}
              · {formatTo12Hour(activeSchedule.startTime)}
            </p>
          )}
        </div>

        {selectedCategory && (
          <span
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold capitalize border shrink-0 ${
              isPrimeCategory(selectedCategory)
                ? "bg-[#F5B83D]/15 border-[#F5B83D]/40 text-[#F5B83D]"
                : "bg-white/[0.06] border-white/10 text-zinc-200"
            }`}
          >
            {selectedCategory}
          </span>
        )}
      </div>

      {/* Hold Timer Banner */}
      {bookingLock && (
        <div className="flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl bg-[#E11D48]/12 border border-[#E11D48]/35">
          <div className="flex items-center gap-2 text-xs font-medium text-rose-100">
            <LuClock className="w-4 h-4 text-[#E11D48] shrink-0" />
            <span>Seats held for</span>
          </div>
          <span className="font-heading font-bold text-base tabular-nums text-white">
            {formatCountdown(lockCountdown)}
          </span>
        </div>
      )}

      {/* Seats Breakdown */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-xs text-zinc-400">
          <span>Selected Seats ({selectedSeats.length})</span>
          {!bookingLock && selectedSeats.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedSeats([])}
              className="text-zinc-400 hover:text-white underline-offset-2 hover:underline cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        {selectedSeats.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {[...selectedSeats].sort().map((seat) => (
              <span
                key={seat}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1D1D27] border border-white/10 text-xs font-medium text-white"
              >
                {seat}
                {!bookingLock && (
                  <button
                    type="button"
                    aria-label={`Remove seat ${seat}`}
                    onClick={() => toggleSeat(seat)}
                    className="text-zinc-400 hover:text-[#E11D48] cursor-pointer"
                  >
                    <LuX className="w-3 h-3" />
                  </button>
                )}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-xs text-zinc-500 py-1">
            Tap available seats in the theater layout to begin.
          </p>
        )}
      </div>

      {/* Totals */}
      <div className="pt-3 border-t border-white/[0.08] space-y-2">
        <div className="flex items-center justify-between text-xs text-zinc-400">
          <span>
            Tickets ({selectedSeats.length} × ₹{unitPrice})
          </span>
          <span className="text-zinc-200 font-medium">₹{totalAmount}</span>
        </div>
        <div className="flex items-center justify-between pt-1">
          <span className="text-sm font-medium text-zinc-300">Total Amount</span>
          <span className="font-heading text-2xl font-bold text-white tabular-nums">
            ₹{totalAmount}
          </span>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="space-y-2.5 pt-1">
        {bookingLock ? (
          <>
            <Button
              size="lg"
              className="w-full"
              disabled={paymentStatus === "pending"}
              onClick={handlePayNow}
            >
              {paymentStatus === "pending" ? (
                <>
                  <LuRefreshCw className="w-4 h-4 animate-spin" />
                  Processing Payment...
                </>
              ) : (
                <>
                  <LuCreditCard className="w-4 h-4" />
                  Pay ₹{totalAmount} Now
                </>
              )}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              className="w-full"
              disabled={releasingLock || paymentStatus === "pending"}
              onClick={handleReleaseHold}
            >
              {releasingLock ? "Releasing..." : "Change Seats"}
            </Button>
          </>
        ) : !user ? (
          <a href={googleAuthHref} className="block">
            <Button size="lg" className="w-full">
              <LuLogIn className="w-4 h-4" />
              Sign In to Book Seats
            </Button>
          </a>
        ) : (
          <Button
            size="lg"
            className="w-full"
            disabled={selectedSeats.length === 0 || lockingSeats}
            onClick={handleLockSeats}
          >
            {lockingSeats ? (
              <>
                <LuRefreshCw className="w-4 h-4 animate-spin" />
                Holding Seats...
              </>
            ) : (
              <>
                <LuTicket className="w-4 h-4" />
                {selectedSeats.length > 0
                  ? `Hold ${selectedSeats.length} ${
                      selectedSeats.length === 1 ? "Seat" : "Seats"
                    } · ₹${totalAmount}`
                  : "Select Seats to Continue"}
              </>
            )}
          </Button>
        )}
      </div>
    </Card>
  );

  return (
    <div
      className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6 ${
        selectedSeats.length > 0 ? "pb-24 lg:pb-8" : "pb-8"
      }`}
    >
      <MovieDetails
        movie={movie}
        selectedDate={selectedDate}
        selectedTime={
          activeSchedule ? formatTo12Hour(activeSchedule.startTime) : null
        }
        onWatchTrailer={setTrailerMovie}
      />

      {schedules.length === 0 ? (
        <StateMessage
          variant="empty"
          title="No showtimes available yet"
          description="Showtimes for this title haven't been scheduled yet. Check back soon or explore other movies."
          actionLabel="Browse Movies"
          onAction={() => navigate("/")}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 items-start">
          {/* Left Selection Column */}
          <div className="space-y-6 min-w-0">
            {bookingLock && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#15151C] border border-[#E11D48]/35 text-xs text-zinc-300">
                <span className="inline-flex items-center gap-2">
                  <LuLock className="w-4 h-4 text-[#E11D48]" />
                  Showtime & seats are locked while your hold timer is active.
                </span>
                <button
                  type="button"
                  onClick={handleReleaseHold}
                  disabled={releasingLock}
                  className="text-xs font-semibold text-[#E11D48] hover:underline cursor-pointer"
                >
                  Release Hold
                </button>
              </div>
            )}

            {/* Showtime Selection Card */}
            <Card className="p-5 sm:p-6 space-y-6">
              <DateSelector
                availableDates={availableDates}
                selectedDate={selectedDate}
                disabled={Boolean(bookingLock)}
                onSelect={handleSelectDate}
              />

              <TimeSelector
                availableTimes={availableTimes}
                selectedTime={selectedTime}
                disabled={Boolean(bookingLock)}
                onSelect={handleSelectTime}
              />
            </Card>

            {/* Seat Tier + Seat Map */}
            {Array.isArray(seatCategoriesMap) &&
              seatCategoriesMap.length > 0 && (
                <Card className="p-5 sm:p-6 space-y-6">
                  <SeatTypeSelector
                    seatCategories={seatCategoriesMap}
                    selectedCategory={selectedCategory}
                    disabled={Boolean(bookingLock)}
                    onSelect={handleSelectCategory}
                  />

                  <div className="pt-2 border-t border-white/[0.06]">
                    <SeatMap
                      seatCategories={seatCategoriesMap}
                      selectedCategory={selectedCategory}
                      selectedSeats={selectedSeats}
                      lockedSeatKeys={lockedSeatKeys}
                      disabled={Boolean(bookingLock)}
                      onSeatClick={toggleSeat}
                    />
                  </div>
                </Card>
              )}

            {/* Inline Mobile Summary Card */}
            <div className="lg:hidden">{SummaryContent()}</div>
          </div>

          {/* Sticky Desktop Summary Column */}
          <aside className="hidden lg:block sticky top-24">
            {SummaryContent()}
          </aside>
        </div>
      )}

      {/* Anchored Mobile/Tablet Checkout Dock */}
      {selectedSeats.length > 0 && (
        <div className="lg:hidden fixed bottom-[57px] md:bottom-0 inset-x-0 z-30 bg-[#15151C]/95 backdrop-blur-xl border-t border-white/15 px-4 py-3 shadow-[0_-10px_30px_rgba(0,0,0,0.65)]">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-zinc-400 truncate">
                {selectedSeats.length}{" "}
                {selectedSeats.length === 1 ? "seat" : "seats"} ({[...selectedSeats].sort().join(", ")})
                {bookingLock ? ` · Hold ${formatCountdown(lockCountdown)}` : ""}
              </p>
              <p className="font-heading text-lg font-bold text-white tabular-nums">
                ₹{totalAmount}{" "}
                <span className="text-xs font-normal text-zinc-400 capitalize">
                  · {selectedCategory}
                </span>
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {bookingLock ? (
                <>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={releasingLock || paymentStatus === "pending"}
                    onClick={handleReleaseHold}
                  >
                    Release
                  </Button>
                  <Button
                    size="sm"
                    disabled={paymentStatus === "pending"}
                    onClick={handlePayNow}
                  >
                    {paymentStatus === "pending" ? "Processing..." : "Pay Now"}
                  </Button>
                </>
              ) : !user ? (
                <a href={googleAuthHref}>
                  <Button size="sm">Sign In</Button>
                </a>
              ) : (
                <Button
                  size="sm"
                  disabled={lockingSeats}
                  onClick={handleLockSeats}
                >
                  {lockingSeats ? "Holding..." : "Hold Seats"}
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Trailer Modal */}
      <Modal
        isOpen={Boolean(trailerMovie)}
        onClose={() => setTrailerMovie(null)}
        title={trailerMovie ? `${trailerMovie.title} — Trailer` : "Trailer"}
      >
        {trailerMovie &&
          (embedUrl ? (
            <div className="aspect-video w-full rounded-xl overflow-hidden bg-black">
              <iframe
                src={embedUrl}
                title={`${trailerMovie.title} trailer`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full border-0"
              />
            </div>
          ) : (
            <div className="py-6 text-center space-y-4">
              <p className="text-sm text-zinc-300">
                Watch the official trailer on the external provider.
              </p>
              <a
                href={trailerMovie.trailerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-sm font-medium transition-colors"
              >
                Open Trailer
                <LuExternalLink className="w-4 h-4" />
              </a>
            </div>
          ))}
      </Modal>
    </div>
  );
};

export default BookingPage;
