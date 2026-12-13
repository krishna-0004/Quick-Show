import React, { useEffect, useState, useMemo, useCallback } from "react";
import { toast } from "react-toastify";
import { LuPencil, LuPlus, LuTrash2 } from "react-icons/lu";
import { api } from "../../utils/axios";
import { formatTo12Hour } from "../../utils/time";
import ScheduleForm from "../../components/Admin/ScheduleForm";
import Card from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import Modal from "../../components/ui/Modal";
import StateMessage from "../../components/ui/StateMessage";
import { SkeletonBlock } from "../../components/ui/Skeleton";
import { TablePagination, TableSearchBar } from "../../components/Admin/TableToolbar";

const PAGE_SIZE = 10;

const Show = () => {
  const [schedules, setSchedules] = useState([]);
  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [page, setPage] = useState(1);

  const [showForm, setShowForm] = useState(false);
  const [editSchedule, setEditSchedule] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [schRes, movRes] = await Promise.all([
        api.get("/show", { params: { limit: 100 } }),
        api.get("/movie", { params: { limit: 100 } }),
      ]);
      if (schRes.data?.success) setSchedules(schRes.data.schedules || []);
      if (movRes.data?.success) setMovies(movRes.data.movies || []);
    } catch {
      toast.error("Failed to load show schedules.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    setPage(1);
  }, [searchTerm]);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/show/${deleteTarget._id}`);
      toast.success("Schedule deleted.");
      setDeleteTarget(null);
      await fetchAll();
    } catch {
      toast.error("Failed to delete schedule.");
    } finally {
      setDeleting(false);
    }
  };

  const needle = searchTerm.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      schedules.filter((s) => {
        if (!needle) return true;
        const title = String(s.movieId?.title || "").toLowerCase();
        const dateStr = s.date
          ? new Date(s.date).toLocaleDateString().toLowerCase()
          : "";
        return title.includes(needle) || dateStr.includes(needle);
      }),
    [schedules, needle]
  );

  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="space-y-6">
      <Card className="p-5 space-y-4">
        <TableSearchBar
          value={searchTerm}
          onChange={setSearchTerm}
          placeholder="Search showtimes by movie title or date..."
          rightSlot={
            <Button
              size="sm"
              onClick={() => {
                setEditSchedule(null);
                setShowForm(true);
              }}
            >
              <LuPlus className="w-4 h-4" />
              Add Schedule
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
            title="No schedules found"
            description="Create a new show schedule or clear your search filter."
          />
        ) : (
          <div className="overflow-x-auto cinema-scrollbar">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-white/[0.08] text-xs uppercase tracking-wider text-zinc-400">
                  <th className="py-3 pr-4">Movie</th>
                  <th className="py-3 pr-4">Date</th>
                  <th className="py-3 pr-4">Time Window</th>
                  <th className="py-3 pr-4">Tiers</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {paginated.map((s) => (
                  <tr key={s._id} className="hover:bg-white/[0.02]">
                    <td className="py-3 pr-4 font-medium text-white">
                      {s.movieId?.title || "Untitled Movie"}
                    </td>
                    <td className="py-3 pr-4 text-zinc-300 whitespace-nowrap">
                      {new Date(s.date).toLocaleDateString()}
                    </td>
                    <td className="py-3 pr-4 text-zinc-300 whitespace-nowrap">
                      {formatTo12Hour(s.startTime)} – {formatTo12Hour(s.endTime)}
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex flex-wrap gap-1.5">
                        {(s.seatCategories || []).map((c) => (
                          <span
                            key={c.type}
                            className={`px-2 py-0.5 rounded-md text-[11px] font-medium border capitalize ${
                              c.type === "prime"
                                ? "bg-[#F5B83D]/12 border-[#F5B83D]/35 text-[#F5B83D]"
                                : "bg-white/[0.05] border-white/10 text-zinc-300"
                            }`}
                          >
                            {c.type}: ₹{c.price}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          aria-label="Edit schedule"
                          onClick={() => {
                            setEditSchedule(s);
                            setShowForm(true);
                          }}
                        >
                          <LuPencil className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          aria-label="Delete schedule"
                          onClick={() => setDeleteTarget(s)}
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
        <ScheduleForm
          schedule={editSchedule}
          movies={movies}
          onClose={() => setShowForm(false)}
          onSuccess={() => {
            setShowForm(false);
            fetchAll();
          }}
        />
      )}

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Delete Show Schedule"
        maxWidth="max-w-md"
      >
        <div className="space-y-5">
          <p className="text-sm text-zinc-300">
            Delete schedule for{" "}
            <strong className="text-white">
              {deleteTarget?.movieId?.title || "this movie"}
            </strong>{" "}
            at {deleteTarget ? formatTo12Hour(deleteTarget.startTime) : ""}?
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
              {deleting ? "Deleting..." : "Delete Schedule"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default Show;
