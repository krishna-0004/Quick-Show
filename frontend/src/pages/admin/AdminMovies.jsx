import React, { useEffect, useState, useMemo, useCallback } from "react";
import { toast } from "react-toastify";
import { LuPencil, LuPlus, LuTrash2 } from "react-icons/lu";
import { api } from "../../utils/axios";
import MovieForm from "../../components/Admin/MovieForm";
import Card from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import Modal from "../../components/ui/Modal";
import PosterImage from "../../components/ui/PosterImage";
import StateMessage from "../../components/ui/StateMessage";
import { SkeletonBlock } from "../../components/ui/Skeleton";
import { TablePagination, TableSearchBar } from "../../components/Admin/TableToolbar";

const PAGE_SIZE = 10;

const AdminMovies = () => {
  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [page, setPage] = useState(1);

  const [showForm, setShowForm] = useState(false);
  const [editMovie, setEditMovie] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchMovies = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/movie", { params: { limit: 100 } });
      if (res.data?.success) {
        setMovies(res.data.movies || []);
      }
    } catch {
      toast.error("Failed to load movies.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMovies();
  }, [fetchMovies]);

  useEffect(() => {
    setPage(1);
  }, [searchTerm]);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/movie/${deleteTarget._id}`);
      toast.success("Movie deleted.");
      setDeleteTarget(null);
      await fetchMovies();
    } catch {
      toast.error("Failed to delete movie.");
    } finally {
      setDeleting(false);
    }
  };

  const needle = searchTerm.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      movies.filter(
        (m) =>
          !needle ||
          String(m.title || "").toLowerCase().includes(needle) ||
          String(m.language || "").toLowerCase().includes(needle) ||
          (Array.isArray(m.genre) ? m.genre.join(" ") : String(m.genre || ""))
            .toLowerCase()
            .includes(needle)
      ),
    [movies, needle]
  );

  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="space-y-6">
      <Card className="p-5 space-y-4">
        <TableSearchBar
          value={searchTerm}
          onChange={setSearchTerm}
          placeholder="Search movies by title, language, genre..."
          rightSlot={
            <Button
              size="sm"
              onClick={() => {
                setEditMovie(null);
                setShowForm(true);
              }}
            >
              <LuPlus className="w-4 h-4" />
              Add Movie
            </Button>
          }
        />

        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <SkeletonBlock key={i} className="h-14 rounded-xl" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <StateMessage
            variant="empty"
            title="No movies found"
            description="Add a new movie or clear your search filter."
          />
        ) : (
          <div className="overflow-x-auto cinema-scrollbar">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-white/[0.08] text-xs uppercase tracking-wider text-zinc-400">
                  <th className="py-3 pr-4">Movie</th>
                  <th className="py-3 pr-4">Language</th>
                  <th className="py-3 pr-4">Genre</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 pr-4">Release</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {paginated.map((m) => (
                  <tr key={m._id} className="hover:bg-white/[0.02]">
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-14 rounded-lg overflow-hidden bg-[#1D1D27] border border-white/10 shrink-0">
                          <PosterImage
                            src={m.poster?.url || m.poster}
                            alt={m.title}
                            title={m.title}
                          />
                        </div>
                        <span className="font-medium text-white line-clamp-1">
                          {m.title}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-zinc-300">
                      {m.language || "—"}
                    </td>
                    <td className="py-3 pr-4 text-xs text-zinc-300">
                      {Array.isArray(m.genre) ? m.genre.join(", ") : m.genre}
                    </td>
                    <td className="py-3 pr-4">
                      <span className="inline-flex px-2.5 py-0.5 rounded-full bg-white/[0.06] border border-white/10 text-[11px] font-medium capitalize text-zinc-200">
                        {String(m.status || "").replace("_", " ")}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-zinc-400 whitespace-nowrap text-xs">
                      {m.releaseDate
                        ? new Date(m.releaseDate).toLocaleDateString()
                        : "—"}
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          aria-label={`Edit ${m.title}`}
                          onClick={() => {
                            setEditMovie(m);
                            setShowForm(true);
                          }}
                        >
                          <LuPencil className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          aria-label={`Delete ${m.title}`}
                          onClick={() => setDeleteTarget(m)}
                        >
                          <LuTrash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <TablePagination
          page={page}
          totalItems={filtered.length}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
        />
      </Card>

      {showForm && (
        <MovieForm
          movie={editMovie}
          onClose={() => setShowForm(false)}
          onSuccess={() => {
            setShowForm(false);
            fetchMovies();
          }}
        />
      )}

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Delete Movie"
        maxWidth="max-w-md"
      >
        <div className="space-y-5">
          <p className="text-sm text-zinc-300">
            Are you sure you want to delete{" "}
            <strong className="text-white">{deleteTarget?.title}</strong>? This action cannot be undone.
          </p>
          <div className="flex justify-end gap-3">
            <Button
              variant="ghost"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={deleting}
              onClick={confirmDelete}
            >
              {deleting ? "Deleting..." : "Delete Movie"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default AdminMovies;
