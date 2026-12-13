import React from "react";

const VARIANT_CLASSES = {
  primary:
    "bg-[#E11D48] hover:bg-[#BE123C] text-white shadow-[0_8px_24px_rgba(225,29,72,0.3)] border border-transparent",
  secondary:
    "bg-[#15151C] hover:bg-[#1E1E28] text-zinc-100 border border-white/10 hover:border-white/20",
  ghost:
    "bg-transparent hover:bg-white/[0.06] text-zinc-300 hover:text-white border border-transparent",
  danger:
    "bg-rose-950/70 hover:bg-rose-900 text-rose-200 border border-rose-500/30",
};

const SIZE_CLASSES = {
  sm: "px-3.5 py-2 text-xs rounded-xl gap-1.5",
  md: "px-5 py-2.5 text-sm rounded-xl gap-2",
  lg: "px-6 py-3.5 text-base rounded-2xl gap-2.5",
};

const Button = ({
  children,
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  disabled = false,
  ...props
}) => {
  return (
    <button
      type={type}
      disabled={disabled}
      className={`inline-flex items-center justify-center font-medium transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98] ${
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary
      } ${SIZE_CLASSES[size] || SIZE_CLASSES.md} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
};

export default Button;
