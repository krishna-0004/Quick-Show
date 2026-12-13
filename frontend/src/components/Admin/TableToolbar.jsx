import React from "react";
import { LuChevronLeft, LuChevronRight, LuSearch, LuX } from "react-icons/lu";
import Button from "../ui/Button";

export const TableSearchBar = ({
  value,
  onChange,
  placeholder = "Search...",
  rightSlot,
}) => (
  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div className="relative flex-1 max-w-sm">
      <LuSearch
        aria-hidden="true"
        className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="w-full bg-[#0B0B0F] text-sm text-zinc-100 placeholder:text-zinc-500 border border-white/10 rounded-xl py-2 pl-10 pr-9 focus:border-[#E11D48] focus:outline-none"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
        >
          <LuX className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
    {rightSlot && <div className="shrink-0">{rightSlot}</div>}
  </div>
);

export const TablePagination = ({
  page,
  totalItems,
  pageSize = 10,
  onPageChange,
}) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalItems === 0) return null;

  const start = (page - 1) * pageSize + 1;
  const end = Math.min(totalItems, page * pageSize);

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-white/[0.08] text-xs text-zinc-400">
      <span>
        Showing {start}–{end} of {totalItems}
      </span>
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <LuChevronLeft className="w-3.5 h-3.5" />
          Prev
        </Button>
        <span className="px-2 text-zinc-300 font-medium tabular-nums">
          Page {page} / {totalPages}
        </span>
        <Button
          variant="secondary"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <LuChevronRight className="w-3.5 h-3.5" />
        </Button>
      </div>
    </div>
  );
};
