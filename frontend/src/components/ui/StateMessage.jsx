import React from "react";
import { LuCircleAlert, LuFilm, LuRefreshCw } from "react-icons/lu";
import Button from "./Button";

const StateMessage = ({
  variant = "empty",
  title,
  description,
  actionLabel,
  onAction,
}) => {
  const isError = variant === "error";
  const Icon = isError ? LuCircleAlert : LuFilm;

  return (
    <div className="flex flex-col items-center justify-center text-center bg-[#15151C] border border-white/[0.08] rounded-2xl px-6 py-12 max-w-lg mx-auto my-8">
      <div
        className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-4 ${
          isError
            ? "bg-rose-500/15 text-[#E11D48] border border-rose-500/25"
            : "bg-white/[0.06] text-zinc-300 border border-white/10"
        }`}
      >
        <Icon className="w-6 h-6" />
      </div>
      <h3 className="text-lg font-semibold text-white mb-1.5">{title}</h3>
      {description && (
        <p className="text-sm text-zinc-400 max-w-md mb-5 leading-relaxed">
          {description}
        </p>
      )}
      {actionLabel && onAction && (
        <Button variant="secondary" size="sm" onClick={onAction}>
          {isError && <LuRefreshCw className="w-4 h-4" />}
          {actionLabel}
        </Button>
      )}
    </div>
  );
};

export default StateMessage;
