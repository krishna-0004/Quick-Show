import React, { useState, useEffect, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import useEmblaCarousel from "embla-carousel-react";
import Autoplay from "embla-carousel-autoplay";
import {
  LuChevronLeft,
  LuChevronRight,
  LuClock,
  LuGlobe,
  LuInfo,
  LuStar,
  LuTicket,
} from "react-icons/lu";
import Button from "./ui/Button";
import PosterImage from "./ui/PosterImage";
import { formatDuration, optimizeImageUrl } from "../utils/movieHelpers";

const HeroBanner = ({ movies = [], onOpenDetails }) => {
  const slides = movies.slice(0, 6);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const prefersReducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const autoplayRef = useRef(
    Autoplay({
      delay: 6000,
      stopOnInteraction: false,
      stopOnMouseEnter: true,
    })
  );

  const [emblaRef, emblaApi] = useEmblaCarousel(
    {
      loop: slides.length > 1,
      align: "start",
      duration: prefersReducedMotion ? 0 : 28,
    },
    slides.length > 1 && !prefersReducedMotion ? [autoplayRef.current] : []
  );

  const onSelect = useCallback(() => {
    if (!emblaApi) return;
    setSelectedIndex(emblaApi.selectedScrollSnap());
  }, [emblaApi]);

  useEffect(() => {
    if (!emblaApi) return;
    onSelect();
    emblaApi.on("select", onSelect);
    emblaApi.on("reInit", onSelect);
    return () => {
      emblaApi.off("select", onSelect);
      emblaApi.off("reInit", onSelect);
    };
  }, [emblaApi, onSelect]);

  const scrollPrev = useCallback(() => emblaApi?.scrollPrev(), [emblaApi]);
  const scrollNext = useCallback(() => emblaApi?.scrollNext(), [emblaApi]);
  const scrollTo = useCallback((idx) => emblaApi?.scrollTo(idx), [emblaApi]);

  const handleKeyDown = (e) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      scrollPrev();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      scrollNext();
    }
  };

  if (slides.length === 0) return null;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured Movies"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className="relative rounded-3xl overflow-hidden bg-[#15151C] border border-white/[0.08] shadow-[0_24px_80px_rgba(0,0,0,0.6)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E11D48]"
    >
      {/* Embla Viewport */}
      <div ref={emblaRef} className="overflow-hidden">
        <div className="flex">
          {slides.map((movie, idx) => {
            const isActive = idx === selectedIndex;
            const prevIndex = (selectedIndex - 1 + slides.length) % slides.length;
            const nextIndex = (selectedIndex + 1) % slides.length;
            const shouldRenderMedia =
              idx === selectedIndex || idx === prevIndex || idx === nextIndex;
            const durationLabel = formatDuration(movie.duration);
            const hasRating = Number(movie.rating) > 0;
            const isBookable =
              movie.status === "now_showing" && movie.bookingStatus === "open";

            return (
              <div
                key={movie._id}
                role="group"
                aria-roledescription="slide"
                aria-label={`${idx + 1} of ${slides.length}: ${movie.title}`}
                className="relative flex-[0_0_100%] min-w-0 min-h-[380px] sm:min-h-[450px] lg:min-h-[500px] flex items-center"
              >
                {/* Full-bleed Backdrop (only mounted for visible & adjacent slides) */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none overflow-hidden"
                >
                  {shouldRenderMedia && movie.poster?.url && (
                    <img
                      src={optimizeImageUrl(movie.poster.url, 640)}
                      alt=""
                      width={640}
                      height={400}
                      loading={idx === 0 ? "eager" : "lazy"}
                      fetchPriority={idx === 0 ? "high" : undefined}
                      decoding={idx === 0 ? "sync" : "async"}
                      className={`w-full h-full object-cover blur-xl ${
                        idx === 0
                          ? "scale-110 opacity-40"
                          : `transition-transform duration-1000 ease-out ${
                              isActive ? "scale-110 opacity-40" : "scale-100 opacity-25"
                            }`
                      }`}
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-r from-[#0B0B0F] via-[#0B0B0F]/85 to-[#0B0B0F]/45" />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B0B0F] via-transparent to-[#0B0B0F]/35" />
                </div>

                {/* Slide Content */}
                <div
                  className={`relative z-10 w-full grid grid-cols-1 md:grid-cols-[1fr_auto] items-center gap-8 px-5 pt-7 pb-16 sm:px-10 sm:py-12 lg:px-14 ${
                    idx === 0
                      ? "opacity-100"
                      : `transition-opacity duration-500 ${
                          isActive ? "opacity-100" : "opacity-60"
                        }`
                  }`}
                >
                  <div className="space-y-4 sm:space-y-5 max-w-2xl">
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

                    <h1 className="font-heading text-3xl sm:text-5xl lg:text-6xl font-bold text-white tracking-tight leading-[1.06] line-clamp-2">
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
                      <Link
                        to={`/book/${movie._id}`}
                        className="w-full sm:w-auto"
                      >
                        <Button size="lg" className="w-full sm:w-auto">
                          <LuTicket className="w-4 h-4" />
                          {isBookable ? "Book Now" : "Showtimes"}
                        </Button>
                      </Link>
                      <Button
                        variant="secondary"
                        size="lg"
                        className="w-full sm:w-auto"
                        onClick={() => onOpenDetails?.(movie)}
                      >
                        <LuInfo className="w-4 h-4" />
                        Details
                      </Button>
                    </div>
                  </div>

                  {/* Crisp 2:3 Poster Frame on Tablet/Desktop */}
                  <div className="hidden md:flex justify-end">
                    <Link
                      to={`/book/${movie._id}`}
                      aria-label={`View showtimes for ${movie.title}`}
                      className="block w-48 lg:w-60 aspect-[2/3] rounded-2xl overflow-hidden border border-white/15 shadow-[0_24px_60px_rgba(0,0,0,0.75)] bg-[#15151C] hover:scale-[1.02] transition-transform duration-300"
                    >
                      {shouldRenderMedia && (
                        <PosterImage
                          src={movie.poster?.url}
                          alt={`${movie.title} poster`}
                          title={movie.title}
                          width={480}
                          height={720}
                          priority={idx === 0}
                        />
                      )}
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Controls Overlay */}
      {slides.length > 1 && (
        <div className="absolute bottom-4 inset-x-5 sm:inset-x-10 lg:inset-x-14 z-20 flex items-center justify-between pointer-events-none">
          <div
            className="flex items-center gap-2 pointer-events-auto"
            role="tablist"
            aria-label="Select featured movie"
          >
            {slides.map((slide, idx) => {
              const isActive = idx === selectedIndex;
              return (
                <button
                  key={slide._id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`Slide ${idx + 1}: ${slide.title}`}
                  onClick={() => scrollTo(idx)}
                  className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                    isActive
                      ? "w-7 bg-[#E11D48]"
                      : "w-2 bg-white/25 hover:bg-white/45"
                  }`}
                />
              );
            })}
          </div>

          <div className="flex items-center gap-2 pointer-events-auto">
            <button
              type="button"
              onClick={scrollPrev}
              aria-label="Previous slide"
              className="w-9 h-9 rounded-full bg-black/55 hover:bg-black/80 border border-white/15 flex items-center justify-center text-white transition-colors cursor-pointer"
            >
              <LuChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={scrollNext}
              aria-label="Next slide"
              className="w-9 h-9 rounded-full bg-black/55 hover:bg-black/80 border border-white/15 flex items-center justify-center text-white transition-colors cursor-pointer"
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
