import React from "react";
import { LuArmchair, LuCrown } from "react-icons/lu";

export function isPrimeCategory(type) {
  return typeof type === "string" && type.toLowerCase().includes("prime");
}

const SeatTypeSelector = ({
  seatCategories = [],
  selectedCategory,
  disabled = false,
  onSelect,
}) => {
  if (seatCategories.length === 0) return null;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Select Seat Tier
        </span>
      </div>

      <div
        role="radiogroup"
        aria-label="Seat tiers"
        className="grid grid-cols-1 sm:grid-cols-2 gap-3"
      >
        {seatCategories.map((cat) => {
          const isSelected = selectedCategory === cat.type;
          const prime = isPrimeCategory(cat.type);
          const availableCount = Array.isArray(cat.seats)
            ? cat.seats.filter((s) => !s.isBooked).length
            : cat.availableSeats ?? 0;
          const Icon = prime ? LuCrown : LuArmchair;

          return (
            <button
              key={cat.type}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={disabled}
              onClick={() => onSelect?.(cat.type)}
              className={`flex items-center justify-between gap-3 p-3.5 rounded-2xl border text-left transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                isSelected
                  ? prime
                    ? "bg-[#F5B83D]/12 border-[#F5B83D] shadow-[0_0_20px_rgba(245,184,61,0.16)]"
                    : "bg-[#E11D48]/12 border-[#E11D48] shadow-[0_0_20px_rgba(225,29,72,0.18)]"
                  : "bg-[#0B0B0F] border-white/10 hover:border-white/25"
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    prime
                      ? "bg-[#F5B83D]/15 text-[#F5B83D] border border-[#F5B83D]/30"
                      : isSelected
                      ? "bg-[#E11D48]/20 text-[#E11D48] border border-[#E11D48]/35"
                      : "bg-white/[0.06] text-zinc-300 border border-white/10"
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p
                    className={`font-heading font-semibold text-sm capitalize truncate ${
                      prime ? "text-[#F5B83D]" : "text-white"
                    }`}
                  >
                    {cat.type}
                  </p>
                  <p className="text-xs text-zinc-400">
                    {availableCount} {availableCount === 1 ? "seat" : "seats"} left
                  </p>
                </div>
              </div>

              <span className="font-heading text-base font-bold text-white shrink-0">
                ₹{cat.price}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default SeatTypeSelector;
