import React, { useState } from "react";
import { toast } from "react-toastify";
import { LuRefreshCw } from "react-icons/lu";
import { api } from "../../utils/axios";
import Modal from "../ui/Modal";
import Button from "../ui/Button";
import { Input, Select } from "../ui/Input";

const ScheduleForm = ({ schedule, movies = [], onClose, onSuccess }) => {
  const [loading, setLoading] = useState(false);

  const [form, setForm] = useState({
    movieId: schedule?.movieId?._id || schedule?.movieId || "",
    date: schedule?.date
      ? new Date(schedule.date).toISOString().slice(0, 10)
      : "",
    startTime: schedule?.startTime || "",
    endTime: schedule?.endTime || "",
    seatCategories: schedule?.seatCategories?.map((c) => ({
      type: c.type,
      price: c.price,
      rows: c.rows,
      cols: c.cols,
    })) || [
      { type: "prime", price: 350, rows: 4, cols: 16 },
      { type: "classic", price: 200, rows: 10, cols: 10 },
    ],
  });

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSeatChange = (index, field, value) => {
    setForm((prev) => {
      const updated = prev.seatCategories.map((cat, idx) =>
        idx === index ? { ...cat, [field]: value } : cat
      );
      return { ...prev, seatCategories: updated };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const payload = {
        ...form,
        seatCategories: form.seatCategories.map((c) => ({
          type: c.type,
          rows: Number(c.rows),
          cols: Number(c.cols),
          price: Number(c.price),
        })),
      };

      if (schedule) {
        await api.put(`/show/${schedule._id}`, payload);
        toast.success("Schedule updated successfully.");
      } else {
        await api.post("/show", payload);
        toast.success("Schedule created successfully.");
      }
      onSuccess?.();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to save schedule.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={schedule ? "Edit Show Schedule" : "Add Show Schedule"}
      maxWidth="max-w-2xl"
    >
      <form
        onSubmit={handleSubmit}
        className="space-y-5 max-h-[75vh] overflow-y-auto cinema-scrollbar pr-1"
      >
        <Select
          id="schedule-movieId"
          name="movieId"
          label="Movie"
          value={form.movieId}
          onChange={handleChange}
          required
        >
          <option value="">Choose a movie...</option>
          {movies.map((m) => (
            <option key={m._id} value={m._id}>
              {m.title}
            </option>
          ))}
        </Select>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Input
            id="schedule-date"
            type="date"
            name="date"
            label="Show Date"
            value={form.date}
            onChange={handleChange}
            required
          />
          <Input
            id="schedule-start"
            type="time"
            name="startTime"
            label="Start Time"
            value={form.startTime}
            onChange={handleChange}
            required
          />
          <Input
            id="schedule-end"
            type="time"
            name="endTime"
            label="End Time"
            value={form.endTime}
            onChange={handleChange}
            required
          />
        </div>

        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Seat Categories
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {form.seatCategories.map((cat, idx) => (
              <div
                key={cat.type}
                className="p-4 rounded-2xl bg-[#0B0B0F] border border-white/[0.08] space-y-3"
              >
                <p
                  className={`font-heading text-sm font-semibold capitalize ${
                    cat.type === "prime" ? "text-[#F5B83D]" : "text-white"
                  }`}
                >
                  {cat.type} Tier
                </p>

                <Input
                  id={`cat-${cat.type}-price`}
                  type="number"
                  min={1}
                  label="Price (₹)"
                  value={cat.price}
                  onChange={(e) =>
                    handleSeatChange(idx, "price", e.target.value)
                  }
                  required
                />

                <div className="grid grid-cols-2 gap-3">
                  <Input
                    id={`cat-${cat.type}-rows`}
                    type="number"
                    min={1}
                    max={26}
                    label="Rows"
                    value={cat.rows}
                    onChange={(e) =>
                      handleSeatChange(idx, "rows", e.target.value)
                    }
                    required
                  />
                  <Input
                    id={`cat-${cat.type}-cols`}
                    type="number"
                    min={1}
                    max={30}
                    label="Cols"
                    value={cat.cols}
                    onChange={(e) =>
                      handleSeatChange(idx, "cols", e.target.value)
                    }
                    required
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/[0.08]">
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" disabled={loading}>
            {loading ? (
              <>
                <LuRefreshCw className="w-4 h-4 animate-spin" />
                Saving...
              </>
            ) : schedule ? (
              "Update Schedule"
            ) : (
              "Create Schedule"
            )}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default ScheduleForm;
