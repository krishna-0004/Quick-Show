import React from "react";
import { Link } from "react-router-dom";
import { LuPlay, LuStar, LuTicket } from "react-icons/lu";
import Button from "./ui/Button";
import PosterImage from "./ui/PosterImage";
import { formatDuration } from "../utils/movieHelpers";

const MovieCard = ({ movie, onWatchTrailer }) => {
  const durationLabel = formatDuration(movie.duration);
  const hasRating = Number(movie.rating) > 0;
  const isNowShowing = movie.status === "now_showing";
  const isBookable = isNowShowing && movie.bookingStatus === "open";
  const metaParts = [movie.language, durationLabel].filter(Boolean);

  return (
    <article className="group flex flex-col bg-[#15151C] border border-white/[0.08] rounded-2xl overflow-hidden shadow-[0_12px_32px_rgba(0,0,0,0.4)] hover:border-white/20 hover:-translate-y-1 transition-all duration-300">
      {/* 2:3 Poster */}
      <Link
        to={`/book/${movie._id}`}
        className="relative aspect-[2/3] w-full overflow-hidden bg-[#1D1D27] block"
      >
        <PosterImage
          src={movie.poster?.url}
          alt={`${movie.title} poster`}
          title={movie.title}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0B0F]/90 via-transparent to-black/25 pointer-events-none" />

        {/* Status Pill */}
        {!isBookable && (
          <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-black/75 backdrop-blur-md border border-white/15 text-[11px] font-medium text-zinc-200">
            {isNowShowing ? "Booking Soon" : "Coming Soon"}
          </span>
        )}

        {/* Rating Badge (only if real rating exists) */}
        {hasRating && (
          <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-black/75 backdrop-blur-md border border-white/15 text-[11px] font-semibold text-white">
            <LuStar className="w-3 h-3 text-[#E11D48]" />
            {Number(movie.rating).toFixed(1)}
          </span>
        )}
      </Link>

      {/* Details */}
      <div className="flex-1 flex flex-col justify-between p-3 sm:p-3.5 gap-3">
        <div className="space-y-1.5">
          <Link to={`/book/${movie._id}`} className="block">
            <h3 className="font-heading font-semibold text-sm sm:text-base text-white line-clamp-1 group-hover:text-[#E11D48] transition-colors">
              {movie.title}
            </h3>
          </Link>

          {metaParts.length > 0 && (
            <p className="text-xs text-zinc-400 truncate">
              {metaParts.join(" · ")}
            </p>
          )}

          {Array.isArray(movie.genre) && movie.genre.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {movie.genre.slice(0, 2).map((g) => (
                <span
                  key={g}
                  className="px-2 py-0.5 rounded-md bg-[#1D1D27] border border-white/[0.06] text-[11px] text-zinc-300"
                >
                  {g}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 pt-1">
          <Link
            to={`/book/${movie._id}`}
            aria-label={`${isBookable ? "Book tickets for" : "View details for"} ${movie.title}`}
            className="flex-1 min-w-0"
          >
            <Button
              variant={isBookable ? "primary" : "secondary"}
              size="sm"
              className="w-full whitespace-nowrap px-2 sm:px-3.5"
            >
              <LuTicket className="hidden sm:inline w-3.5 h-3.5 shrink-0" />
              <span>{isBookable ? "Book Now" : "Details"}</span>
            </Button>
          </Link>

          {movie.trailerUrl && onWatchTrailer && (
            <button
              type="button"
              onClick={() => onWatchTrailer(movie)}
              aria-label={`Watch trailer for ${movie.title}`}
              title="Watch trailer"
              className="p-2 rounded-xl bg-[#1D1D27] hover:bg-white/[0.1] border border-white/10 text-zinc-200 hover:text-white transition-colors cursor-pointer shrink-0"
            >
              <LuPlay className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
};

export default MovieCard;
