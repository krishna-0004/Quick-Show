import React, { useState, useEffect } from "react";
import { LuFilm } from "react-icons/lu";

const PosterImage = ({
  src,
  alt,
  title,
  className = "w-full h-full object-cover",
  priority = false,
}) => {
  const [failed, setFailed] = useState(!src);

  useEffect(() => {
    setFailed(!src);
  }, [src]);

  if (failed || !src) {
    return (
      <div
        role="img"
        aria-label={alt || title || "Movie poster"}
        className="w-full h-full bg-gradient-to-br from-[#1D1D27] via-[#15151C] to-[#0B0B0F] flex flex-col items-center justify-center p-4 text-center select-none"
      >
        <div className="w-11 h-11 rounded-2xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-zinc-400 mb-2.5">
          <LuFilm className="w-5 h-5" />
        </div>
        {title && (
          <p className="font-heading text-xs font-semibold text-zinc-300 line-clamp-2 max-w-[14ch]">
            {title}
          </p>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt || title || "Movie poster"}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

export default PosterImage;
