import React from "react";
import { LuCalendarDays, LuClock } from "react-icons/lu";
import { formatTo12Hour } from "../utils/time";

function formatDateBadge(dateStr) {
  const dateObj = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(dateObj.getTime())) {
    return { weekday: "", day: dateStr, month: "" };
  }
  return {
    weekday: dateObj.toLocaleDateString("en-IN", { weekday: "short" }),
    day: dateObj.toLocaleDateString("en-IN", { day: "2-digit" }),
    month: dateObj.toLocaleDateString("en-IN", { month: "short" }),
  };
}

export const DateSelector = ({
  availableDates = [],
  selectedDate,
  disabled = false,
  onSelect,
}) => {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
        <LuCalendarDays className="w-4 h-4 text-[#E11D48]" />
        <span>Select Date</span>
      </div>

      <div
        role="radiogroup"
        aria-label="Show dates"
        className="flex items-center gap-2.5 overflow-x-auto cinema-scrollbar pb-1"
      >
        {availableDates.map((dateStr) => {
          const { weekday, day, month } = formatDateBadge(dateStr);
          const isSelected = selectedDate === dateStr;
          return (
            <button
              key={dateStr}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={disabled}
              onClick={() => onSelect?.(dateStr)}
              className={`shrink-0 min-w-[68px] px-3 py-2.5 rounded-2xl border text-center transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                isSelected
                  ? "bg-[#E11D48] border-[#E11D48] text-white shadow-[0_8px_20px_rgba(225,29,72,0.3)]"
                  : "bg-[#0B0B0F] border-white/10 text-zinc-300 hover:border-white/25 hover:text-white"
              }`}
            >
              <span
                className={`block text-[11px] uppercase tracking-wider ${
                  isSelected ? "text-rose-100" : "text-zinc-500"
                }`}
              >
                {weekday}
              </span>
              <span className="block font-heading text-lg font-bold leading-tight my-0.5">
                {day}
              </span>
              <span
                className={`block text-[11px] ${
                  isSelected ? "text-rose-100" : "text-zinc-400"
                }`}
              >
                {month}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const TimeSelector = ({
  availableTimes = [],
  selectedTime,
  disabled = false,
  onSelect,
}) => {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
        <LuClock className="w-4 h-4 text-[#E11D48]" />
        <span>Select Showtime</span>
      </div>

      {availableTimes.length === 0 ? (
        <p className="text-sm text-zinc-400 py-2">
          No showtimes scheduled for this date.
        </p>
      ) : (
        <div
          role="radiogroup"
          aria-label="Showtimes"
          className="flex flex-wrap gap-2.5"
        >
          {availableTimes.map((slot) => {
            const isSelected = selectedTime === slot._id;
            const totalAvailable = Array.isArray(slot.seatCategories)
              ? slot.seatCategories.reduce(
                  (acc, cat) =>
                    acc +
                    (Array.isArray(cat.seats)
                      ? cat.seats.filter((s) => !s.isBooked).length
                      : Number(cat.availableSeats || 0)),
                  0
                )
              : 0;
            const isSoldOut = totalAvailable === 0;

            return (
              <button
                key={slot._id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                disabled={disabled || isSoldOut}
                onClick={() => onSelect?.(slot._id)}
                className={`px-4 py-2.5 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  isSelected
                    ? "bg-[#E11D48]/15 border-[#E11D48] text-white shadow-[0_0_20px_rgba(225,29,72,0.2)]"
                    : "bg-[#0B0B0F] border-white/10 text-zinc-200 hover:border-white/25"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isSelected ? "bg-[#E11D48]" : "bg-emerald-500"
                    }`}
                  />
                  <span className="font-heading text-sm font-semibold">
                    {formatTo12Hour(slot.startTime)}
                  </span>
                </div>
                <span className="block text-[11px] text-zinc-400 mt-0.5 pl-4">
                  {isSoldOut ? "Sold out" : `${totalAvailable} seats open`}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
