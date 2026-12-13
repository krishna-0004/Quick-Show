import React, { useEffect, useState, useMemo } from "react";
import { toast } from "react-toastify";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  LuArmchair,
  LuCalendarDays,
  LuChartBar,
  LuClapperboard,
  LuEye,
  LuIndianRupee,
  LuTickets,
  LuTrendingUp,
  LuUsers,
} from "react-icons/lu";
import { api } from "../../utils/axios";
import { formatTo12Hour } from "../../utils/time";
import { useDocumentTitle } from "../../utils/useDocumentTitle";
import Card from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import Modal from "../../components/ui/Modal";
import StateMessage from "../../components/ui/StateMessage";
import { SkeletonBlock } from "../../components/ui/Skeleton";
import { TablePagination, TableSearchBar } from "../../components/Admin/TableToolbar";

const TABS = [
  { id: "summary", label: "Overview" },
  { id: "schedules", label: "Schedules" },
  { id: "bookings", label: "Bookings" },
  { id: "payments", label: "Payments" },
  { id: "users", label: "Users" },
];

const PAGE_SIZE = 10;

const StatusPill = ({ value }) => {
  const norm = String(value || "").toLowerCase();
  let cls = "bg-white/[0.06] border-white/10 text-zinc-300";
  if (norm === "confirmed" || norm === "success" || norm === "admin") {
    cls = "bg-emerald-500/15 border-emerald-500/30 text-emerald-300";
  } else if (norm === "cancelled" || norm === "failed" || norm === "refund_required") {
    cls = "bg-rose-500/15 border-rose-500/30 text-rose-300";
  } else if (norm === "locked" || norm === "pending") {
    cls = "bg-amber-500/15 border-amber-500/30 text-amber-300";
  }
  return (
    <span
      className={`inline-flex px-2.5 py-0.5 rounded-full border text-[11px] font-medium capitalize ${cls}`}
    >
      {value || "—"}
    </span>
  );
};

const AdminDashboard = () => {
  useDocumentTitle("Admin Dashboard", "QuickShow analytics, schedules, bookings, and revenue.");
  const [activeTab, setActiveTab] = useState("summary");
  const [searchTerm, setSearchTerm] = useState("");
  const [page, setPage] = useState(1);

  const [summary, setSummary] = useState(null);
  const [schedules, setSchedules] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [payments, setPayments] = useState([]);
  const [users, setUsers] = useState([]);
  const [totals, setTotals] = useState({
    schedules: 0,
    bookings: 0,
    payments: 0,
    users: 0,
  });
  const [loading, setLoading] = useState(true);
  const [tabLoading, setTabLoading] = useState(false);

  const [seatMapModal, setSeatMapModal] = useState(null);
  const [loadingSeatMap, setLoadingSeatMap] = useState(false);

  useEffect(() => {
    setPage(1);
    setSearchTerm("");
  }, [activeTab]);

  useEffect(() => {
    setPage(1);
  }, [searchTerm]);

  useEffect(() => {
    let active = true;
    const loadOverview = async () => {
      setLoading(true);
      try {
        const [sumRes, schRes] = await Promise.all([
          api.get("/admin/summary"),
          api.get("/admin/schedules", { params: { page: 1, limit: PAGE_SIZE } }),
        ]);
        if (!active) return;
        if (sumRes.data?.success) setSummary(sumRes.data.summary);
        if (schRes.data?.success) {
          setSchedules(schRes.data.schedules || []);
          setTotals((prev) => ({
            ...prev,
            schedules: schRes.data.pagination?.total ?? (schRes.data.schedules || []).length,
          }));
        }
      } catch {
        if (active) toast.error("Failed to load dashboard metrics.");
      } finally {
        if (active) setLoading(false);
      }
    };
    loadOverview();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (activeTab === "summary") return;
    let active = true;
    const loadTabPage = async () => {
      setTabLoading(true);
      try {
        const res = await api.get(`/admin/${activeTab}`, {
          params: { page, limit: PAGE_SIZE },
        });
        if (!active || !res.data?.success) return;
        const rows = res.data[activeTab] || [];
        const total = res.data.pagination?.total ?? rows.length;
        if (activeTab === "schedules") setSchedules(rows);
        if (activeTab === "bookings") setBookings(rows);
        if (activeTab === "payments") setPayments(rows);
        if (activeTab === "users") setUsers(rows);
        setTotals((prev) => ({ ...prev, [activeTab]: total }));
      } catch {
        if (active) toast.error(`Failed to load ${activeTab}.`);
      } finally {
        if (active) setTabLoading(false);
      }
    };
    loadTabPage();
    return () => {
      active = false;
    };
  }, [activeTab, page]);

  const fetchSeatMapDetails = async (scheduleId) => {
    setLoadingSeatMap(true);
    try {
      const res = await api.get(`/admin/schedules/${scheduleId}/seats`);
      if (res.data?.success) {
        setSeatMapModal(res.data);
      } else {
        toast.error("Failed to fetch seat map.");
      }
    } catch {
      toast.error("Failed to load seat map.");
    } finally {
      setLoadingSeatMap(false);
    }
  };

  // Real-data charts computed from backend summary & schedule occupancy
  const revenueByDate = useMemo(() => {
    const rows = summary?.dailyRevenue || [];
    return rows.map((item) => ({
      ...item,
      label: String(item.date || "").slice(5),
    }));
  }, [summary]);

  const topShowsOccupancy = useMemo(() => {
    return [...schedules]
      .sort((a, b) => (b.bookedSeats || 0) - (a.bookedSeats || 0))
      .slice(0, 6)
      .map((s) => ({
        name:
          (s.movieTitle || "Show").length > 14
            ? `${s.movieTitle.slice(0, 14)}…`
            : s.movieTitle || "Show",
        booked: Number(s.bookedSeats || 0),
        total: Number(s.totalSeats || 0),
      }));
  }, [schedules]);

  const statCards = [
    {
      title: "Total Movies",
      value: summary?.totalMovies ?? 0,
      icon: LuClapperboard,
    },
    {
      title: "Total Shows",
      value: summary?.totalShows ?? 0,
      icon: LuCalendarDays,
    },
    {
      title: "Total Users",
      value: summary?.totalUsers ?? 0,
      icon: LuUsers,
    },
    {
      title: "Total Bookings",
      value: summary?.totalBookings ?? 0,
      icon: LuTickets,
    },
    {
      title: "Seats Booked",
      value: summary?.totalSeatsBooked ?? 0,
      icon: LuArmchair,
    },
    {
      title: "Total Revenue",
      value: summary?.totalRevenue ?? 0,
      prefix: "₹",
      icon: LuIndianRupee,
      highlight: true,
    },
  ];

  const needle = searchTerm.trim().toLowerCase();

  const filteredSchedules = useMemo(
    () =>
      schedules.filter(
        (s) =>
          !needle ||
          String(s.movieTitle || "").toLowerCase().includes(needle) ||
          String(s.date || "").toLowerCase().includes(needle)
      ),
    [schedules, needle]
  );

  const filteredBookings = useMemo(
    () =>
      bookings.filter(
        (b) =>
          !needle ||
          String(b.user || "").toLowerCase().includes(needle) ||
          String(b.email || "").toLowerCase().includes(needle) ||
          String(b.movie || "").toLowerCase().includes(needle) ||
          String(b.bookingStatus || "").toLowerCase().includes(needle)
      ),
    [bookings, needle]
  );

  const filteredPayments = useMemo(
    () =>
      payments.filter(
        (p) =>
          !needle ||
          String(p.transactionId || "").toLowerCase().includes(needle) ||
          String(p.user || "").toLowerCase().includes(needle) ||
          String(p.movie || "").toLowerCase().includes(needle) ||
          String(p.status || "").toLowerCase().includes(needle)
      ),
    [payments, needle]
  );

  const filteredUsers = useMemo(
    () =>
      users.filter(
        (u) =>
          !needle ||
          String(u.name || "").toLowerCase().includes(needle) ||
          String(u.email || "").toLowerCase().includes(needle) ||
          String(u.role || "").toLowerCase().includes(needle)
      ),
    [users, needle]
  );

  const slicePage = (list) => list;

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <SkeletonBlock key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <SkeletonBlock className="h-72 rounded-2xl" />
          <SkeletonBlock className="h-72 rounded-2xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Dashboard sections"
        className="inline-flex flex-wrap items-center gap-1 p-1 rounded-2xl bg-[#15151C] border border-white/[0.08]"
      >
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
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

      {/* OVERVIEW TAB */}
      {activeTab === "summary" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {statCards.map((card) => {
              const Icon = card.icon;
              return (
                <Card key={card.title} className="p-5 flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                      {card.title}
                    </p>
                    <p className="font-heading text-2xl sm:text-3xl font-bold text-white tabular-nums">
                      {card.prefix || ""}
                      {Number(card.value || 0).toLocaleString()}
                    </p>
                  </div>
                  <span
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                      card.highlight
                        ? "bg-[#E11D48]/15 border border-[#E11D48]/30 text-[#E11D48]"
                        : "bg-white/[0.06] border border-white/10 text-zinc-300"
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </span>
                </Card>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Revenue Trend Chart */}
            <Card className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-heading text-base font-semibold text-white">
                    Daily Confirmed Revenue
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Computed from verified payment records
                  </p>
                </div>
                <LuTrendingUp className="w-5 h-5 text-[#E11D48]" />
              </div>

              {revenueByDate.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-sm text-zinc-500">
                  No verified payment records yet.
                </div>
              ) : (
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={revenueByDate}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                      <XAxis dataKey="label" stroke="#71717A" fontSize={11} />
                      <YAxis stroke="#71717A" fontSize={11} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#15151C",
                          border: "1px solid rgba(255,255,255,0.12)",
                          borderRadius: "12px",
                          color: "#F4F4F5",
                        }}
                      />
                      <Bar dataKey="revenue" name="Revenue (₹)" fill="#E11D48" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            {/* Show Seat Occupancy Chart */}
            <Card className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-heading text-base font-semibold text-white">
                    Top Shows by Booked Seats
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Booked vs. total theater capacity
                  </p>
                </div>
                <LuChartBar className="w-5 h-5 text-zinc-300" />
              </div>

              {topShowsOccupancy.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-sm text-zinc-500">
                  No schedule occupancy data available.
                </div>
              ) : (
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={topShowsOccupancy}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                      <XAxis dataKey="name" stroke="#71717A" fontSize={11} />
                      <YAxis stroke="#71717A" fontSize={11} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#15151C",
                          border: "1px solid rgba(255,255,255,0.12)",
                          borderRadius: "12px",
                          color: "#F4F4F5",
                        }}
                      />
                      <Bar dataKey="booked" name="Booked Seats" fill="#E11D48" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="total" name="Total Seats" fill="#272734" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* SCHEDULES TAB */}
      {activeTab === "schedules" && (
        <Card className="p-5 space-y-4">
          <TableSearchBar
            value={searchTerm}
            onChange={setSearchTerm}
            placeholder="Search schedules by movie or date..."
          />

          {filteredSchedules.length === 0 ? (
            <StateMessage
              variant="empty"
              title="No schedules match"
              description="Try another movie title or date."
            />
          ) : (
            <div className="overflow-x-auto cinema-scrollbar">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-white/[0.08] text-xs uppercase tracking-wider text-zinc-400">
                    <th className="py-3 pr-4">Movie</th>
                    <th className="py-3 pr-4">Date</th>
                    <th className="py-3 pr-4">Time</th>
                    <th className="py-3 pr-4">Seats</th>
                    <th className="py-3 pr-4">Revenue</th>
                    <th className="py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {slicePage(filteredSchedules).map((s) => (
                    <tr key={s._id} className="hover:bg-white/[0.02]">
                      <td className="py-3 pr-4 font-medium text-white">
                        {s.movieTitle}
                      </td>
                      <td className="py-3 pr-4 text-zinc-300 whitespace-nowrap">
                        {new Date(s.date).toLocaleDateString()}
                      </td>
                      <td className="py-3 pr-4 text-zinc-300 whitespace-nowrap">
                        {formatTo12Hour(s.startTime)} – {formatTo12Hour(s.endTime)}
                      </td>
                      <td className="py-3 pr-4 text-zinc-300 tabular-nums">
                        {s.bookedSeats} / {s.totalSeats}
                      </td>
                      <td className="py-3 pr-4 text-white font-medium tabular-nums">
                        ₹{Number(s.totalRevenue || 0).toLocaleString()}
                      </td>
                      <td className="py-3 text-right">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={loadingSeatMap}
                          onClick={() => fetchSeatMapDetails(s._id)}
                        >
                          <LuEye className="w-3.5 h-3.5" />
                          View Seats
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
            totalItems={needle ? filteredSchedules.length : totals.schedules}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </Card>
      )}

      {/* BOOKINGS TAB */}
      {activeTab === "bookings" && (
        <Card className="p-5 space-y-4">
          <TableSearchBar
            value={searchTerm}
            onChange={setSearchTerm}
            placeholder="Search bookings by user, email, movie, status..."
          />

          {filteredBookings.length === 0 ? (
            <StateMessage
              variant="empty"
              title="No bookings match"
              description="Adjust your search query to inspect other bookings."
            />
          ) : (
            <div className="overflow-x-auto cinema-scrollbar">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-white/[0.08] text-xs uppercase tracking-wider text-zinc-400">
                    <th className="py-3 pr-4">User</th>
                    <th className="py-3 pr-4">Movie</th>
                    <th className="py-3 pr-4">Show</th>
                    <th className="py-3 pr-4">Seats</th>
                    <th className="py-3 pr-4">Amount</th>
                    <th className="py-3 pr-4">Booking</th>
                    <th className="py-3">Payment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {slicePage(filteredBookings).map((b) => (
                    <tr key={b.bookingId} className="hover:bg-white/[0.02]">
                      <td className="py-3 pr-4">
                        <p className="font-medium text-white">{b.user}</p>
                        <p className="text-xs text-zinc-400">{b.email}</p>
                      </td>
                      <td className="py-3 pr-4 text-zinc-200">{b.movie}</td>
                      <td className="py-3 pr-4 text-zinc-300 whitespace-nowrap text-xs">
                        {new Date(b.date).toLocaleDateString()} ·{" "}
                        {formatTo12Hour(b.startTime)}
                      </td>
                      <td className="py-3 pr-4 text-zinc-200 text-xs">
                        {Array.isArray(b.seats) ? b.seats.join(", ") : ""} ({b.category})
                      </td>
                      <td className="py-3 pr-4 font-medium text-white tabular-nums">
                        ₹{Number(b.amount || 0).toLocaleString()}
                      </td>
                      <td className="py-3 pr-4">
                        <StatusPill value={b.bookingStatus} />
                      </td>
                      <td className="py-3">
                        <StatusPill value={b.paymentStatus} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <TablePagination
            page={page}
            totalItems={needle ? filteredBookings.length : totals.bookings}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </Card>
      )}

      {/* PAYMENTS TAB */}
      {activeTab === "payments" && (
        <Card className="p-5 space-y-4">
          <TableSearchBar
            value={searchTerm}
            onChange={setSearchTerm}
            placeholder="Search payments by txn ID, user, movie, status..."
          />

          {filteredPayments.length === 0 ? (
            <StateMessage
              variant="empty"
              title="No payments match"
              description="Adjust your search query to inspect other transactions."
            />
          ) : (
            <div className="overflow-x-auto cinema-scrollbar">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-white/[0.08] text-xs uppercase tracking-wider text-zinc-400">
                    <th className="py-3 pr-4">Txn ID</th>
                    <th className="py-3 pr-4">User</th>
                    <th className="py-3 pr-4">Movie</th>
                    <th className="py-3 pr-4">Amount</th>
                    <th className="py-3 pr-4">Provider</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {slicePage(filteredPayments).map((p) => (
                    <tr key={p.transactionId} className="hover:bg-white/[0.02]">
                      <td className="py-3 pr-4 font-mono text-xs text-zinc-300">
                        {p.transactionId}
                      </td>
                      <td className="py-3 pr-4 text-white">{p.user}</td>
                      <td className="py-3 pr-4 text-zinc-300">{p.movie}</td>
                      <td className="py-3 pr-4 font-medium text-white tabular-nums">
                        ₹{Number(p.amount || 0).toLocaleString()}
                      </td>
                      <td className="py-3 pr-4 text-zinc-300 capitalize">
                        {p.provider}
                      </td>
                      <td className="py-3 pr-4">
                        <StatusPill value={p.status} />
                      </td>
                      <td className="py-3 text-xs text-zinc-400 whitespace-nowrap">
                        {new Date(p.date).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <TablePagination
            page={page}
            totalItems={needle ? filteredPayments.length : totals.payments}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </Card>
      )}

      {/* USERS TAB */}
      {activeTab === "users" && (
        <Card className="p-5 space-y-4">
          <TableSearchBar
            value={searchTerm}
            onChange={setSearchTerm}
            placeholder="Search users by name, email, role..."
          />

          {filteredUsers.length === 0 ? (
            <StateMessage
              variant="empty"
              title="No users match"
              description="Try another name or email."
            />
          ) : (
            <div className="overflow-x-auto cinema-scrollbar">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-white/[0.08] text-xs uppercase tracking-wider text-zinc-400">
                    <th className="py-3 pr-4">Name</th>
                    <th className="py-3 pr-4">Email</th>
                    <th className="py-3 pr-4">Role</th>
                    <th className="py-3 pr-4">Bookings</th>
                    <th className="py-3">Total Spent</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {slicePage(filteredUsers).map((u) => (
                    <tr key={u.userId} className="hover:bg-white/[0.02]">
                      <td className="py-3 pr-4 font-medium text-white">
                        {u.name}
                      </td>
                      <td className="py-3 pr-4 text-zinc-300">{u.email}</td>
                      <td className="py-3 pr-4">
                        <StatusPill value={u.role} />
                      </td>
                      <td className="py-3 pr-4 text-zinc-200 tabular-nums">
                        {u.totalBookings}
                      </td>
                      <td className="py-3 font-medium text-white tabular-nums">
                        ₹{Number(u.totalAmountSpent || 0).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <TablePagination
            page={page}
            totalItems={needle ? filteredUsers.length : totals.users}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </Card>
      )}

      {/* SEAT MAP MODAL */}
      <Modal
        isOpen={Boolean(seatMapModal)}
        onClose={() => setSeatMapModal(null)}
        title={seatMapModal?.movieTitle || "Schedule Seat Map"}
        maxWidth="max-w-4xl"
      >
        {seatMapModal && (
          <div className="space-y-5 max-h-[75vh] overflow-y-auto cinema-scrollbar pr-1">
            <p className="text-xs text-zinc-400">
              {seatMapModal.date} · {formatTo12Hour(seatMapModal.showTime)}
            </p>
            {(seatMapModal.seatCategories || seatMapModal.categories || []).map((cat) => (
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
                      title={
                        seat.isBooked && seat.bookedBy
                          ? `Booked by ${seat.bookedBy.name} (${seat.bookedBy.email})`
                          : "Available"
                      }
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

export default AdminDashboard;
