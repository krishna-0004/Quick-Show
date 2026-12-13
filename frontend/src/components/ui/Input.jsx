import React from "react";
import { LuChevronDown } from "react-icons/lu";

export const Input = ({
  label,
  icon: Icon,
  rightElement,
  error,
  className = "",
  containerClassName = "",
  id,
  ...props
}) => {
  return (
    <div className={`space-y-1.5 ${containerClassName}`}>
      {label && (
        <label
          htmlFor={id}
          className="block text-xs font-medium text-zinc-400 uppercase tracking-wider"
        >
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {Icon && (
          <Icon
            aria-hidden="true"
            className="w-4 h-4 text-zinc-400 absolute left-3.5 pointer-events-none"
          />
        )}
        <input
          id={id}
          className={`w-full bg-[#15151C] text-sm text-zinc-100 placeholder:text-zinc-500 border border-white/10 rounded-xl py-2.5 ${
            Icon ? "pl-10" : "pl-3.5"
          } ${rightElement ? "pr-10" : "pr-3.5"} transition-colors hover:border-white/20 focus:border-[#E11D48] focus:outline-none ${className}`}
          {...props}
        />
        {rightElement && (
          <div className="absolute right-2.5 flex items-center">{rightElement}</div>
        )}
      </div>
      {error && <p className="text-xs text-rose-400">{error}</p>}
    </div>
  );
};

export const Select = ({
  label,
  icon: Icon,
  options = [],
  className = "",
  containerClassName = "",
  id,
  children,
  ...props
}) => {
  return (
    <div className={`space-y-1.5 ${containerClassName}`}>
      {label && (
        <label
          htmlFor={id}
          className="block text-xs font-medium text-zinc-400 uppercase tracking-wider"
        >
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {Icon && (
          <Icon
            aria-hidden="true"
            className="w-4 h-4 text-zinc-400 absolute left-3.5 pointer-events-none"
          />
        )}
        <select
          id={id}
          className={`w-full appearance-none bg-[#15151C] text-sm text-zinc-100 border border-white/10 rounded-xl py-2.5 ${
            Icon ? "pl-10" : "pl-3.5"
          } pr-9 transition-colors hover:border-white/20 focus:border-[#E11D48] focus:outline-none cursor-pointer ${className}`}
          {...props}
        >
          {children ||
            options.map((opt) => (
              <option
                key={opt.value}
                value={opt.value}
                className="bg-[#15151C] text-zinc-100"
              >
                {opt.label}
              </option>
            ))}
        </select>
        <LuChevronDown
          aria-hidden="true"
          className="w-4 h-4 text-zinc-400 absolute right-3 pointer-events-none"
        />
      </div>
    </div>
  );
};
