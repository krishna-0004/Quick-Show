import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  LuChevronLeft,
  LuChevronRight,
  LuClock,
  LuGlobe,
  LuPlay,
  LuStar,
  LuTicket,
} from "react-icons/lu";
import Button from "./ui/Button";
import PosterImage from "./ui/PosterImage";
import { formatDuration } from "../utils/movieHelpers";

const HeroBanner = ({ movies = [], onWatchTrailer }) => {
  const slides = movies.slice(0, 5);
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (activeIndex >= slides.length) {
      setActiveIndex(0);
    }
  }, [activeIndex, slides.length]);

  useEffect(() => {
    if (slides.length <= 1 || paused) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const id = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, 6500);
    return () => clearInterval(id);
  }, [slides.length, paused]);

  if (slides.length === 0) return null;

  const movie = slides[activeIndex] || slides[0];
  const durationLabel = formatDuration(movie.duration);
  const hasRating = Number(movie.rating) > 0;
  const isBookable =
    movie.status === "now_showing" && movie.bookingStatus === "open";

  const goPrev = () => {
    setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const goNext = () => {
    setActiveIndex((prev) => (prev + 1) % slides.length);
  };

  return (
    <section
      aria-label="Featured Movies"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative rounded-3xl overflow-hidden bg-[#15151C] border border-white/[0.08] shadow-[0_24px_80px_rgba(0,0,0,0.6)]"
    >
      {/* Blurred Ambient Poster Layer */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none overflow-hidden"
      >
        {movie.poster?.url && (
          <img
            key={`bg-${movie._id}`}
            src={movie.poster.url}
            alt=""
            className="w-full h-full object-cover scale-110 blur-2xl opacity-35 transition-opacity duration-500"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B0B0F] via-[#0B0B0F]/85 to-[#0B0B0F]/45" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0B0F] via-transparent to-[#0B0B0F]/30" />
      </div>

      {/* Main Content */}
      <div className="relative z-10 grid grid-cols-1 md:grid-cols-[1fr_auto] items-center gap-8 px-5 py-7 sm:px-10 sm:py-11 lg:px-14 lg:py-12 min-h-[320px] sm:min-h-[430px]">
        {/* Left Info */}
        <div key={movie._id} className="space-y-4 sm:space-y-5 max-w-2xl animate-fade-up">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E11D48]/15 border border-[#E11D48]/35 text-xs font-medium text-rose-200">
              <span className="w-1.5 h-1.5 rounded-full bg-[#E11D48]" />
              {isBookable ? "Now Showing" : "Featured"}
            </span>
            {Array.isArray(movie.genre) &&
              movie.genre.slice(0, 3).map((g) => (
                <span
                  key={g}
                  className="px-2.5 py-1 rounded-full bg-white/[0.07] border border-white/10 text-xs text-zinc-300"
                >
                  {g}
                </span>
              ))}
          </div>

          <h1 className="font-heading text-3xl sm:text-5xl lg:text-6xl font-bold text-white tracking-tight leading-[1.06]">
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
            {hasRating && (
              <span className="inline-flex items-center gap-1.5 font-medium text-white">
                <LuStar className="w-4 h-4 text-[#E11D48]" />
                {Number(movie.rating).toFixed(1)}
              </span>
            )}
          </div>

          {movie.description && (
            <p className="text-sm sm:text-base text-zinc-300 leading-relaxed line-clamp-2 sm:line-clamp-3 max-w-xl">
              {movie.description}
            </p>
          )}

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-1">
            <Link to={`/book/${movie._id}`} className="w-full sm:w-auto">
              <Button size="lg" className="w-full sm:w-auto">
                <LuTicket className="w-4 h-4" />
                {isBookable ? "Book Now" : "View Showtimes"}
              </Button>
            </Link>
            {movie.trailerUrl && (
              <Button
                variant="secondary"
                size="lg"
                className="w-full sm:w-auto"
                onClick={() => onWatchTrailer?.(movie)}
              >
                <LuPlay className="w-4 h-4" />
                Watch Trailer
              </Button>
            )}
          </div>
        </div>

        {/* Right 2:3 Spotlight Poster */}
        <div className="hidden md:flex justify-end">
          <Link
            to={`/book/${movie._id}`}
            aria-label={`View showtimes for ${movie.title}`}
            className="block w-48 lg:w-60 aspect-[2/3] rounded-2xl overflow-hidden border border-white/15 shadow-[0_24px_60px_rgba(0,0,0,0.75)] bg-[#15151C] hover:scale-[1.02] transition-transform duration-300"
          >
            <PosterImage
              src={movie.poster?.url}
              alt={`${movie.title} poster`}
              title={movie.title}
              priority
            />
          </Link>
        </div>
      </div>

      {/* Controls Bar */}
      {slides.length > 1 && (
        <div className="relative z-10 flex items-center justify-between px-5 sm:px-10 lg:px-14 pb-5 pt-1">
          <div
            className="flex items-center gap-2"
            role="tablist"
            aria-label="Choose featured movie"
          >
            {slides.map((slide, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={slide._id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`Feature ${slide.title}`}
                  onClick={() => setActiveIndex(idx)}
                  className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                    isActive
                      ? "w-7 bg-[#E11D48]"
                      : "w-2 bg-white/25 hover:bg-white/45"
                  }`}
                />
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous featured movie"
              className="w-9 h-9 rounded-full bg-black/50 hover:bg-black/75 border border-white/15 flex items-center justify-center text-white transition-colors cursor-pointer"
            >
              <LuChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next featured movie"
              className="w-9 h-9 rounded-full bg-black/50 hover:bg-black/75 border border-white/15 flex items-center justify-center text-white transition-colors cursor-pointer"
            >
              <LuChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

export default HeroBanner;
