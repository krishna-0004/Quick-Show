import React, { useState, useEffect, useMemo, useCallback } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  LuCalendar,
  LuClock,
  LuExternalLink,
  LuGlobe,
  LuPlay,
  LuStar,
  LuTicket,
} from "react-icons/lu";
import { api } from "../../utils/axios";
import HeroBanner from "../../components/HeroBanner";
import PublicMovieList from "../../components/PublicMovieList";
import Modal from "../../components/ui/Modal";
import Button from "../../components/ui/Button";
import PosterImage from "../../components/ui/PosterImage";
import { HeroSkeleton } from "../../components/ui/Skeleton";
import {
  formatDuration,
  formatReleaseDate,
  getYouTubeEmbedUrl,
  optimizeImageUrl,
} from "../../utils/movieHelpers";
import { useDocumentTitle } from "../../utils/useDocumentTitle";

const HomePage = () => {
  useDocumentTitle(
    "Now Showing & Upcoming Movies",
    "Browse Now Showing and Coming Soon movies, pick seats live, and book cinema tickets with QuickShow."
  );
  const [searchParams, setSearchParams] = useSearchParams();
  const searchQuery = (searchParams.get("q") || "").trim();

  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [statusFilter, setStatusFilter] = useState("all");
  const [languageFilter, setLanguageFilter] = useState("");
  const [genreFilter, setGenreFilter] = useState("");
  const [trailerMovie, setTrailerMovie] = useState(null);
  const [detailsMovie, setDetailsMovie] = useState(null);

  const fetchMovies = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.get("/movie", { params: { limit: 50 } });
      const list = Array.isArray(data?.movies) ? data.movies : [];
      setMovies(list.filter((m) => m.status !== "expired"));
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          "Could not reach the server. Please try again in a moment."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMovies();
  }, [fetchMovies]);

  const { languages, genres } = useMemo(() => {
    const langSet = new Set();
    const genreSet = new Set();
    for (const m of movies) {
      if (m.language) langSet.add(m.language);
      if (Array.isArray(m.genre)) {
        for (const g of m.genre) {
          if (g) genreSet.add(g);
        }
      }
    }
    return {
      languages: Array.from(langSet).sort(),
      genres: Array.from(genreSet).sort(),
    };
  }, [movies]);

  const featuredMovies = useMemo(() => {
    const nowShowing = movies.filter((m) => m.status === "now_showing");
    const openFirst = [
      ...nowShowing.filter((m) => m.bookingStatus === "open"),
      ...nowShowing.filter((m) => m.bookingStatus !== "open"),
    ];
    return openFirst.length > 0 ? openFirst : movies.slice(0, 5);
  }, [movies]);

  useEffect(() => {
    const heroPoster = featuredMovies[0]?.poster?.url;
    if (!heroPoster) return;
    const href = optimizeImageUrl(heroPoster, 480);
    let link = document.querySelector('link[data-qs-hero-preload="true"]');
    if (!link) {
      link = document.createElement("link");
      link.rel = "preload";
      link.as = "image";
      link.setAttribute("fetchpriority", "high");
      link.setAttribute("data-qs-hero-preload", "true");
      document.head.appendChild(link);
    }
    link.href = href;
  }, [featuredMovies]);

  const filteredMovies = useMemo(() => {
    const needle = searchQuery.toLowerCase();
    return movies.filter((m) => {
      if (statusFilter !== "all" && m.status !== statusFilter) return false;
      if (languageFilter && m.language !== languageFilter) return false;
      if (
        genreFilter &&
        (!Array.isArray(m.genre) || !m.genre.includes(genreFilter))
      ) {
        return false;
      }
      if (needle) {
        const haystack = [
          m.title,
          m.language,
          m.description,
          ...(Array.isArray(m.genre) ? m.genre : []),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      return true;
    });
  }, [movies, statusFilter, languageFilter, genreFilter, searchQuery]);

  const handleResetFilters = () => {
    setStatusFilter("all");
    setLanguageFilter("");
    setGenreFilter("");
    if (searchQuery) {
      const next = new URLSearchParams(searchParams);
      next.delete("q");
      setSearchParams(next, { replace: true });
    }
  };

  const embedUrl = trailerMovie
    ? getYouTubeEmbedUrl(trailerMovie.trailerUrl)
    : null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-10">
      {!searchQuery &&
        (loading ? (
          <HeroSkeleton />
        ) : (
          !error && (
            <HeroBanner
              movies={featuredMovies}
              onOpenDetails={setDetailsMovie}
            />
          )
        ))}

      {searchQuery && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div>
            <p className="text-xs uppercase tracking-wider text-zinc-400">
              Search Results
            </p>
            <h1 className="font-heading text-2xl sm:text-3xl font-bold text-white mt-0.5">
              “{searchQuery}”
            </h1>
          </div>
        </div>
      )}

      <PublicMovieList
        movies={filteredMovies}
        loading={loading}
        error={error}
        statusFilter={statusFilter}
        onStatusChange={setStatusFilter}
        languageFilter={languageFilter}
        onLanguageChange={setLanguageFilter}
        genreFilter={genreFilter}
        onGenreChange={setGenreFilter}
        languages={languages}
        genres={genres}
        searchQuery={searchQuery}
        onResetFilters={handleResetFilters}
        onRetry={fetchMovies}
        onWatchTrailer={setTrailerMovie}
      />

      {/* Movie Details Quick-Preview Modal */}
      <Modal
        isOpen={Boolean(detailsMovie)}
        onClose={() => setDetailsMovie(null)}
        title={detailsMovie?.title || "Movie Details"}
      >
        {detailsMovie && (
          <div className="flex flex-col sm:flex-row gap-5">
            <div className="w-32 sm:w-40 aspect-[2/3] rounded-xl overflow-hidden border border-white/15 bg-[#1D1D27] shrink-0 mx-auto sm:mx-0">
              <PosterImage
                src={detailsMovie.poster?.url}
                alt={`${detailsMovie.title} poster`}
                title={detailsMovie.title}
              />
            </div>
            <div className="flex-1 space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {Array.isArray(detailsMovie.genre) &&
                  detailsMovie.genre.map((g) => (
                    <span
                      key={g}
                      className="px-2.5 py-0.5 rounded-full bg-white/[0.07] border border-white/10 text-xs text-zinc-300"
                    >
                      {g}
                    </span>
                  ))}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-zinc-300">
                {detailsMovie.language && (
                  <span className="inline-flex items-center gap-1.5">
                    <LuGlobe className="w-3.5 h-3.5 text-zinc-400" />
                    {detailsMovie.language}
                  </span>
                )}
                {formatDuration(detailsMovie.duration) && (
                  <span className="inline-flex items-center gap-1.5">
                    <LuClock className="w-3.5 h-3.5 text-zinc-400" />
                    {formatDuration(detailsMovie.duration)}
                  </span>
                )}
                {formatReleaseDate(detailsMovie.releaseDate) && (
                  <span className="inline-flex items-center gap-1.5">
                    <LuCalendar className="w-3.5 h-3.5 text-zinc-400" />
                    {formatReleaseDate(detailsMovie.releaseDate)}
                  </span>
                )}
                {Number(detailsMovie.rating) > 0 && (
                  <span className="inline-flex items-center gap-1 font-medium text-white">
                    <LuStar className="w-3.5 h-3.5 text-[#E11D48]" />
                    {Number(detailsMovie.rating).toFixed(1)}
                  </span>
                )}
              </div>
              {detailsMovie.description && (
                <p className="text-sm text-zinc-300 leading-relaxed">
                  {detailsMovie.description}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <Link
                  to={`/book/${detailsMovie._id}`}
                  onClick={() => setDetailsMovie(null)}
                >
                  <Button size="sm">
                    <LuTicket className="w-4 h-4" />
                    Book Now
                  </Button>
                </Link>
                {detailsMovie.trailerUrl && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      const target = detailsMovie;
                      setDetailsMovie(null);
                      setTrailerMovie(target);
                    }}
                  >
                    <LuPlay className="w-4 h-4" />
                    Watch Trailer
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(trailerMovie)}
        onClose={() => setTrailerMovie(null)}
        title={trailerMovie ? `${trailerMovie.title} — Trailer` : "Trailer"}
      >
        {trailerMovie &&
          (embedUrl ? (
            <div className="aspect-video w-full rounded-xl overflow-hidden bg-black">
              <iframe
                src={embedUrl}
                title={`${trailerMovie.title} trailer`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full border-0"
              />
            </div>
          ) : (
            <div className="py-6 text-center space-y-4">
              <p className="text-sm text-zinc-300">
                Watch the official trailer on the external provider.
              </p>
              <a
                href={trailerMovie.trailerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-sm font-medium transition-colors"
              >
                Open Trailer
                <LuExternalLink className="w-4 h-4" />
              </a>
            </div>
          ))}
      </Modal>
    </div>
  );
};

export default HomePage;
