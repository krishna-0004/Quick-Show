import React from "react";
import { LuLock } from "react-icons/lu";
import { isPrimeCategory } from "./SeatTypeSelector";

const LEGEND_ITEMS = [
  {
    label: "Available",
    swatchClass: "bg-[#1D1D27] border-white/20",
  },
  {
    label: "Premium",
    swatchClass: "bg-[#F5B83D]/15 border-[#F5B83D]/70",
  },
  {
    label: "Selected",
    swatchClass: "bg-[#E11D48] border-[#E11D48]",
  },
  {
    label: "Held",
    swatchClass: "bg-zinc-800/80 border-dashed border-zinc-500",
  },
  {
    label: "Sold",
    swatchClass: "bg-[#0F0F14] border-white/[0.06] opacity-60",
  },
];

const SeatMap = ({
  seatCategories = [],
  selectedCategory,
  selectedSeats = [],
  lockedSeatKeys,
  disabled = false,
  onSeatClick,
}) => {
  const category = seatCategories.find((c) => c.type === selectedCategory);
  if (!category) return null;

  const prime = isPrimeCategory(selectedCategory);

  // Group seats cleanly by leading row letters and sort seats numerically inside each row
  const groupedRows = (category.seats || []).reduce((acc, seat) => {
    const match = String(seat.seatNumber).match(/^[A-Za-z]+/);
    const rowLetter = match ? match[0].toUpperCase() : "R";
    if (!acc[rowLetter]) acc[rowLetter] = [];
    acc[rowLetter].push(seat);
    return acc;
  }, {});

  const sortedRowKeys = Object.keys(groupedRows).sort();

  return (
    <div className="space-y-6">
      {/* Curved Cinema Screen */}
      <div className="flex flex-col items-center pt-1 pb-2 select-none">
        <div className="w-full max-w-md px-4">
          <svg
            viewBox="0 0 400 36"
            className="w-full h-8 overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="screenGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="rgba(255,255,255,0.12)" />
                <stop offset="50%" stopColor="rgba(225,29,72,0.85)" />
                <stop offset="100%" stopColor="rgba(255,255,255,0.12)" />
              </linearGradient>
              <linearGradient id="screenGlow" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="rgba(225,29,72,0.22)" />
                <stop offset="100%" stopColor="rgba(225,29,72,0)" />
              </linearGradient>
            </defs>
            <path
              d="M 16 22 Q 200 -4 384 22 L 396 36 L 4 36 Z"
              fill="url(#screenGlow)"
            />
            <path
              d="M 16 22 Q 200 -4 384 22"
              fill="none"
              stroke="url(#screenGrad)"
              strokeWidth="4"
              strokeLinecap="round"
            />
          </svg>
        </div>
        <p className="text-[11px] uppercase tracking-[0.28em] text-zinc-500 font-medium">
          Screen This Way
        </p>
      </div>

      {/* Seat Rows Container */}
      <div className="overflow-x-auto cinema-scrollbar pb-2">
        <div className="inline-flex flex-col gap-2 min-w-full items-center px-1">
          {sortedRowKeys.map((rowLetter) => {
            const seats = [...groupedRows[rowLetter]].sort((a, b) => {
              const numA = parseInt(String(a.seatNumber).replace(/\D+/g, ""), 10) || 0;
              const numB = parseInt(String(b.seatNumber).replace(/\D+/g, ""), 10) || 0;
              return numA - numB;
            });
            const splitIndex = seats.length >= 6 ? Math.floor(seats.length / 2) : -1;

            return (
              <div key={rowLetter} className="flex items-center gap-2 sm:gap-3">
                <span className="w-4 sm:w-5 text-right text-xs font-semibold text-zinc-500 select-none shrink-0">
                  {rowLetter}
                </span>

                <div className="flex items-center gap-1 sm:gap-1.5">
                  {seats.map((seat, idx) => {
                    const isBooked = Boolean(seat.isBooked);
                    const isSelected = selectedSeats.includes(seat.seatNumber);
                    const isHeldByOther =
                      lockedSeatKeys instanceof Set &&
                      lockedSeatKeys.has(`${selectedCategory}:${seat.seatNumber}`) &&
                      !isSelected;
                    const isSeatDisabled =
                      isBooked || isHeldByOther || (disabled && !isSelected);

                    let stateClass = prime
                      ? "bg-[#F5B83D]/12 border-[#F5B83D]/55 text-[#F5B83D] hover:bg-[#F5B83D]/25 hover:border-[#F5B83D]"
                      : "bg-[#1D1D27] border-white/15 text-zinc-200 hover:bg-white/[0.12] hover:border-white/35";

                    if (isBooked) {
                      stateClass =
                        "bg-[#0F0F14] border-white/[0.06] text-zinc-700 cursor-not-allowed";
                    } else if (isHeldByOther) {
                      stateClass =
                        "bg-zinc-800/80 border-dashed border-zinc-600 text-zinc-500 cursor-not-allowed";
                    } else if (isSelected) {
                      stateClass =
                        "bg-[#E11D48] border-[#E11D48] text-white font-semibold shadow-[0_0_16px_rgba(225,29,72,0.5)] scale-105";
                    }

                    const statusLabel = isBooked
                      ? "sold"
                      : isHeldByOther
                      ? "held by another viewer"
                      : isSelected
                      ? "selected"
                      : "available";

                    return (
                      <React.Fragment key={seat.seatNumber}>
                        {splitIndex > 0 && idx === splitIndex && (
                          <div aria-hidden="true" className="w-3 sm:w-5 shrink-0" />
                        )}
                        <button
                          type="button"
                          disabled={isSeatDisabled || disabled}
                          aria-pressed={isSelected}
                          aria-label={`Seat ${seat.seatNumber}, ${selectedCategory}, ₹${category.price}, ${statusLabel}`}
                          onClick={() => onSeatClick?.(seat.seatNumber)}
                          className={`w-7 h-7 sm:w-8 sm:h-8 rounded-t-lg rounded-b-sm border text-[10px] sm:text-[11px] font-medium flex items-center justify-center transition-all shrink-0 ${
                            isSeatDisabled || disabled
                              ? "cursor-not-allowed"
                              : "cursor-pointer active:scale-95"
                          } ${stateClass}`}
                        >
                          {isBooked ? (
                            <span aria-hidden="true" className="text-[10px]">
                              ×
                            </span>
                          ) : isHeldByOther ? (
                            <LuLock aria-hidden="true" className="w-3.5 h-3.5" />
                          ) : (
                            seat.seatNumber
                          )}
                        </button>
                      </React.Fragment>
                    );
                  })}
                </div>

                <span className="w-4 sm:w-5 text-left text-xs font-semibold text-zinc-500 select-none shrink-0">
                  {rowLetter}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Legend */}
      <div
        aria-label="Seat status legend"
        className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 pt-3 border-t border-white/[0.06] text-xs text-zinc-400"
      >
        {LEGEND_ITEMS.map((item) => (
          <div key={item.label} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className={`w-4 h-4 rounded-t-md rounded-b-[2px] border inline-block ${item.swatchClass}`}
            />
            <span>{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default SeatMap;
