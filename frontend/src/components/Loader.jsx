import React from "react";

const Loader = ({ label = "Loading..." }) => {
  return (
    <div
      className="min-h-[60vh] flex flex-col items-center justify-center gap-4 px-4"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-2">
        <span className="w-2.5 h-2.5 rounded-full bg-[#E11D48] animate-bounce [animation-delay:-0.2s]" />
        <span className="w-2.5 h-2.5 rounded-full bg-[#E11D48]/80 animate-bounce [animation-delay:-0.1s]" />
        <span className="w-2.5 h-2.5 rounded-full bg-[#E11D48]/60 animate-bounce" />
      </div>
      <p className="text-sm text-zinc-400 font-medium">{label}</p>
    </div>
  );
};

export default Loader;
