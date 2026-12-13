import React from "react";
import { LuFilterX, LuGlobe, LuTag } from "react-icons/lu";
import MovieCard from "./MovieCard";
import { Select } from "./ui/Input";
import Button from "./ui/Button";
import { MovieGridSkeleton } from "./ui/Skeleton";
import StateMessage from "./ui/StateMessage";

const STATUS_TABS = [
  { id: "all", label: "All" },
  { id: "now_showing", label: "Now Showing" },
  { id: "coming_soon", label: "Coming Soon" },
];

const SectionHeading = ({ title, count, accent = false }) => (
  <div className="flex items-center justify-between gap-4 mb-5">
    <div className="flex items-center gap-3">
      <span
        aria-hidden="true"
        className={`w-1 h-6 rounded-full ${
          accent ? "bg-[#E11D48]" : "bg-zinc-600"
        }`}
      />
      <h2 className="font-heading text-xl sm:text-2xl font-bold text-white tracking-tight">
        {title}
      </h2>
    </div>
    <span className="px-2.5 py-1 rounded-full bg-[#15151C] border border-white/[0.08] text-xs font-medium text-zinc-400">
      {count} {count === 1 ? "title" : "titles"}
    </span>
  </div>
);

const PublicMovieList = ({
  movies = [],
  loading = false,
  error = null,
  statusFilter = "all",
  onStatusChange,
  languageFilter = "",
  onLanguageChange,
  genreFilter = "",
  onGenreChange,
  languages = [],
  genres = [],
  searchQuery = "",
  onResetFilters,
  onRetry,
  onWatchTrailer,
}) => {
  const hasActiveFilters =
    statusFilter !== "all" ||
    Boolean(languageFilter) ||
    Boolean(genreFilter) ||
    Boolean(searchQuery);

  const nowShowing = movies.filter((m) => m.status === "now_showing");
  const comingSoon = movies.filter((m) => m.status === "coming_soon");

  return (
    <section aria-label="Movie Catalog" className="space-y-8">
      {/* Filter Toolbar */}
      <div className="bg-[#15151C] border border-white/[0.08] rounded-2xl p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        {/* Status Segmented Tabs */}
        <div
          role="tablist"
          aria-label="Filter movies by release status"
          className="inline-flex items-center p-1 rounded-xl bg-[#0B0B0F] border border-white/[0.06] self-start overflow-x-auto max-w-full"
        >
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onStatusChange?.(tab.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? "bg-[#E11D48] text-white shadow-sm"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Language & Genre Selectors */}
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5">
          <Select
            aria-label="Filter by language"
            icon={LuGlobe}
            value={languageFilter}
            onChange={(e) => onLanguageChange?.(e.target.value)}
            containerClassName="sm:w-44"
          >
            <option value="">All Languages</option>
            {languages.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by genre"
            icon={LuTag}
            value={genreFilter}
            onChange={(e) => onGenreChange?.(e.target.value)}
            containerClassName="sm:w-44"
          >
            <option value="">All Genres</option>
            {genres.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </Select>

          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onResetFilters}
              className="min-[420px]:col-span-2 sm:col-span-1 text-zinc-300"
            >
              <LuFilterX className="w-4 h-4" />
              Reset
            </Button>
          )}
        </div>
      </div>

      {/* Content Area */}
      {loading ? (
        <MovieGridSkeleton count={10} />
      ) : error ? (
        <StateMessage
          variant="error"
          title="Unable to load movies"
          description={error}
          actionLabel="Try again"
          onAction={onRetry}
        />
      ) : movies.length === 0 ? (
        <StateMessage
          variant="empty"
          title={
            searchQuery
              ? `No results for "${searchQuery}"`
              : "No movies found"
          }
          description="Try clearing a filter or searching with another keyword."
          actionLabel={hasActiveFilters ? "Clear filters" : undefined}
          onAction={hasActiveFilters ? onResetFilters : undefined}
        />
      ) : (
        <div className="space-y-12">
          {(statusFilter === "all" || statusFilter === "now_showing") &&
            nowShowing.length > 0 && (
              <div>
                <SectionHeading
                  title="Now Showing"
                  count={nowShowing.length}
                  accent
                />
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 sm:gap-6">
                  {nowShowing.map((movie) => (
                    <MovieCard
                      key={movie._id}
                      movie={movie}
                      onWatchTrailer={onWatchTrailer}
                    />
                  ))}
                </div>
              </div>
            )}

          {(statusFilter === "all" || statusFilter === "coming_soon") &&
            comingSoon.length > 0 && (
              <div>
                <SectionHeading
                  title="Coming Soon"
                  count={comingSoon.length}
                />
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 sm:gap-6">
                  {comingSoon.map((movie) => (
                    <MovieCard
                      key={movie._id}
                      movie={movie}
                      onWatchTrailer={onWatchTrailer}
                    />
                  ))}
                </div>
              </div>
            )}
        </div>
      )}
    </section>
  );
};

export default PublicMovieList;
