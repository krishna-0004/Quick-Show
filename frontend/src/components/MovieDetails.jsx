import React from "react";
import { Link } from "react-router-dom";
import {
  LuArrowLeft,
  LuCalendar,
  LuClock,
  LuGlobe,
  LuPlay,
  LuStar,
} from "react-icons/lu";
import Button from "./ui/Button";
import PosterImage from "./ui/PosterImage";
import { formatDuration, formatReleaseDate } from "../utils/movieHelpers";

const MovieDetails = ({
  movie,
  selectedDate,
  selectedTime,
  onWatchTrailer,
}) => {
  if (!movie) return null;

  const durationLabel = formatDuration(movie.duration);
  const releaseLabel = formatReleaseDate(movie.releaseDate);
  const hasRating = Number(movie.rating) > 0;

  let formattedShowDate = selectedDate;
  if (selectedDate && /^\d{4}-\d{2}-\d{2}$/.test(selectedDate)) {
    const d = new Date(`${selectedDate}T00:00:00`);
    if (!Number.isNaN(d.getTime())) {
      formattedShowDate = d.toLocaleDateString("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short",
      });
    }
  }

  return (
    <section
      aria-label="Movie Details"
      className="relative rounded-3xl overflow-hidden bg-[#15151C] border border-white/[0.08] shadow-[0_20px_60px_rgba(0,0,0,0.5)]"
    >
      {/* Subtle Ambient Backdrop */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none overflow-hidden"
      >
        {movie.poster?.url && (
          <img
            src={movie.poster.url}
            alt=""
            className="w-full h-full object-cover scale-110 blur-3xl opacity-25"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B0B0F] via-[#0B0B0F]/85 to-[#0B0B0F]/60" />
      </div>

      <div className="relative z-10 p-5 sm:p-7 space-y-5">
        {/* Top Back Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-zinc-300 hover:text-white transition-colors"
          >
            <LuArrowLeft className="w-4 h-4" />
            Back to Movies
          </Link>

          {formattedShowDate && selectedTime && (
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.06] border border-white/10 text-xs text-zinc-200">
              <LuCalendar className="w-3.5 h-3.5 text-[#E11D48]" />
              <span>
                {formattedShowDate} · {selectedTime}
              </span>
            </div>
          )}
        </div>

        {/* Poster + Metadata */}
        <div className="flex flex-col sm:flex-row gap-5 sm:gap-7 items-start">
          <div className="w-28 sm:w-36 md:w-40 aspect-[2/3] rounded-2xl overflow-hidden border border-white/15 bg-[#1D1D27] shrink-0 shadow-xl">
            <PosterImage
              src={movie.poster?.url}
              alt={`${movie.title} poster`}
              title={movie.title}
              priority
            />
          </div>

          <div className="flex-1 min-w-0 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {Array.isArray(movie.genre) &&
                movie.genre.map((g) => (
                  <span
                    key={g}
                    className="px-2.5 py-0.5 rounded-full bg-white/[0.07] border border-white/10 text-xs text-zinc-300"
                  >
                    {g}
                  </span>
                ))}
            </div>

            <h1 className="font-heading text-2xl sm:text-3xl lg:text-4xl font-bold text-white tracking-tight">
              {movie.title}
            </h1>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-sm text-zinc-300">
              {movie.language && (
                <span className="inline-flex items-center gap-1.5">
                  <LuGlobe className="w-4 h-4 text-zinc-400" />
                  {movie.language}
                </span>
              )}
              {durationLabel && (
                <span className="inline-flex items-center gap-1.5">
                  <LuClock className="w-4 h-4 text-zinc-400" />
                  {durationLabel}
                </span>
              )}
              {releaseLabel && (
                <span className="inline-flex items-center gap-1.5">
                  <LuCalendar className="w-4 h-4 text-zinc-400" />
                  {releaseLabel}
                </span>
              )}
              {hasRating && (
                <span className="inline-flex items-center gap-1.5 font-medium text-white">
                  <LuStar className="w-4 h-4 text-[#E11D48]" />
                  {Number(movie.rating).toFixed(1)}
                </span>
              )}
            </div>

            {movie.description && (
              <p className="text-sm text-zinc-300 leading-relaxed line-clamp-3 max-w-3xl">
                {movie.description}
              </p>
            )}

            {movie.trailerUrl && (
              <div className="pt-1">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onWatchTrailer?.(movie)}
                >
                  <LuPlay className="w-3.5 h-3.5" />
                  Watch Trailer
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

export default MovieDetails;
