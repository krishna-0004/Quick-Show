import React, { useEffect, useState, useMemo } from "react";
import { toast } from "react-toastify";
import { LuEye } from "react-icons/lu";
import { api } from "../../utils/axios";
import { formatTo12Hour } from "../../utils/time";
import Card from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import Modal from "../../components/ui/Modal";
import StateMessage from "../../components/ui/StateMessage";
import { SkeletonBlock } from "../../components/ui/Skeleton";
import { TablePagination, TableSearchBar } from "../../components/Admin/TableToolbar";

const PAGE_SIZE = 10;

const ShowAdmin = () => {
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [page, setPage] = useState(1);

  const [seatMapData, setSeatMapData] = useState(null);

  useEffect(() => {
    const fetchSummary = async () => {
      setLoading(true);
      try {
        const res = await api.get("/show/admin/summary");
        if (res.data?.success) setSchedules(res.data.summary || []);
      } catch {
        toast.error("Failed to fetch show matrix.");
      } finally {
        setLoading(false);
      }
    };
    fetchSummary();
  }, []);

  useEffect(() => {
    setPage(1);
  }, [searchTerm]);

  const handleViewSeatMap = async (scheduleId) => {
    try {
      const res = await api.get(`/show/admin/${scheduleId}/seats`);
      if (res.data?.success) {
        setSeatMapData(res.data.schedule);
      }
    } catch {
      toast.error("Failed to load seat map.");
    }
  };

  const needle = searchTerm.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      schedules.filter((s) => {
        if (!needle) return true;
        const title = String(s.movie?.title || s.movieTitle || "").toLowerCase();
        const dateStr = s.date ? new Date(s.date).toLocaleDateString().toLowerCase() : "";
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
          placeholder="Search shows by movie or date..."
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
            title="No shows found"
            description="No scheduled shows matched your filter."
          />
        ) : (
          <div className="overflow-x-auto cinema-scrollbar">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-white/[0.08] text-xs uppercase tracking-wider text-zinc-400">
                  <th className="py-3 pr-4">Movie</th>
                  <th className="py-3 pr-4">Date</th>
                  <th className="py-3 pr-4">Time</th>
                  <th className="py-3 pr-4">Category Occupancy</th>
                  <th className="py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {paginated.map((s) => (
                  <tr key={s._id} className="hover:bg-white/[0.02]">
                    <td className="py-3 pr-4 font-medium text-white">
                      {s.movie?.title || s.movieTitle || "Movie"}
                    </td>
                    <td className="py-3 pr-4 text-zinc-300 whitespace-nowrap">
                      {new Date(s.date).toLocaleDateString()}
                    </td>
                    <td className="py-3 pr-4 text-zinc-300 whitespace-nowrap">
                      {formatTo12Hour(s.startTime)} – {formatTo12Hour(s.endTime)}
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex flex-wrap gap-1.5">
                        {(s.categories || s.seatCategories || []).map((c) => (
                          <span
                            key={c.type}
                            className="px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/10 text-[11px] text-zinc-300 capitalize"
                          >
                            {c.type}: {c.bookedSeats ?? 0}/{c.totalSeats ?? 0}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 text-right">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleViewSeatMap(s._id)}
                      >
                        <LuEye className="w-3.5 h-3.5" />
                        Inspect Seats
                      </Button>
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

      <Modal
        isOpen={Boolean(seatMapData)}
        onClose={() => setSeatMapData(null)}
        title={seatMapData?.movieId?.title || "Seat Occupancy"}
        maxWidth="max-w-4xl"
      >
        {seatMapData && (
          <div className="space-y-5 max-h-[75vh] overflow-y-auto cinema-scrollbar pr-1">
            {(seatMapData.seatCategories || []).map((cat) => (
              <div
                key={cat.type}
                className="rounded-xl bg-[#0B0B0F] border border-white/[0.08] p-4 space-y-3"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-heading font-semibold uppercase tracking-wider text-white">
                    {cat.type}
                  </span>
                  <span className="text-zinc-400">₹{cat.price}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(cat.seats || []).map((seat) => (
                    <span
                      key={seat.seatNumber}
                      className={`px-2 py-1 rounded-md text-[11px] font-medium border ${
                        seat.isBooked
                          ? "bg-[#E11D48]/20 border-[#E11D48]/50 text-rose-200"
                          : "bg-[#15151C] border-white/10 text-zinc-300"
                      }`}
                    >
                      {seat.seatNumber}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
};

export default ShowAdmin;
