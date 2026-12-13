import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { LuExternalLink } from "react-icons/lu";
import { api } from "../../utils/axios";
import HeroBanner from "../../components/HeroBanner";
import PublicMovieList from "../../components/PublicMovieList";
import Modal from "../../components/ui/Modal";
import { HeroSkeleton } from "../../components/ui/Skeleton";
import { getYouTubeEmbedUrl } from "../../utils/movieHelpers";

const HomePage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const searchQuery = (searchParams.get("q") || "").trim();

  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [statusFilter, setStatusFilter] = useState("all");
  const [languageFilter, setLanguageFilter] = useState("");
  const [genreFilter, setGenreFilter] = useState("");
  const [trailerMovie, setTrailerMovie] = useState(null);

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
              onWatchTrailer={setTrailerMovie}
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
