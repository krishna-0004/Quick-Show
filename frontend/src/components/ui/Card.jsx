import React from "react";

const Card = ({ children, className = "", ...props }) => {
  return (
    <div
      className={`bg-[#15151C] border border-white/[0.08] rounded-2xl shadow-[0_12px_36px_rgba(0,0,0,0.45)] ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};

export default Card;
