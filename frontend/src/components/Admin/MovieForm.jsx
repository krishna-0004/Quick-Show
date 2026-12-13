import React, { useState } from "react";
import { toast } from "react-toastify";
import { LuRefreshCw, LuUpload } from "react-icons/lu";
import { api } from "../../utils/axios";
import Modal from "../ui/Modal";
import Button from "../ui/Button";
import { Input, Select } from "../ui/Input";

const MovieForm = ({ movie, onClose, onSuccess }) => {
  const [form, setForm] = useState({
    title: movie?.title || "",
    description: movie?.description || "",
    language: movie?.language || "",
    genre: Array.isArray(movie?.genre)
      ? movie.genre.join(", ")
      : movie?.genre || "",
    duration: movie?.duration || "",
    releaseDate: movie?.releaseDate ? movie.releaseDate.split("T")[0] : "",
    trailerUrl: movie?.trailerUrl || "",
    posterUrl: movie?.poster?.url || "",
    status: movie?.status || "coming_soon",
    bookingStatus: movie?.bookingStatus || "closed",
  });

  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append("file", file);
    formData.append(
      "upload_preset",
      import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET
    );

    try {
      setUploading(true);
      const res = await fetch(
        `https://api.cloudinary.com/v1_1/${
          import.meta.env.VITE_CLOUDINARY_CLOUD_NAME
        }/image/upload`,
        {
          method: "POST",
          body: formData,
        }
      );
      const data = await res.json();
      if (data.secure_url) {
        setForm((prev) => ({ ...prev, posterUrl: data.secure_url }));
        toast.success("Poster uploaded.");
      } else {
        throw new Error("Invalid Cloudinary response");
      }
    } catch {
      toast.error("Failed to upload poster.");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);

    const payload = {
      ...form,
      duration: form.duration ? Number(form.duration) : undefined,
      genre: form.genre
        .split(",")
        .map((g) => g.trim())
        .filter(Boolean),
    };

    try {
      if (movie) {
        await api.put(`/movie/${movie._id}`, payload);
        toast.success("Movie updated successfully.");
      } else {
        await api.post("/movie", payload);
        toast.success("Movie added successfully.");
      }
      onSuccess?.();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to save movie.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={movie ? "Edit Movie" : "Add Movie"}
      maxWidth="max-w-2xl"
    >
      <form
        onSubmit={handleSubmit}
        className="space-y-4 max-h-[75vh] overflow-y-auto cinema-scrollbar pr-1"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            id="movie-title"
            name="title"
            label="Movie Title"
            value={form.title}
            onChange={handleChange}
            placeholder="e.g. Interstellar"
            required
          />
          <Input
            id="movie-language"
            name="language"
            label="Language"
            value={form.language}
            onChange={handleChange}
            placeholder="e.g. English"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="movie-description"
            className="block text-xs font-medium text-zinc-400 uppercase tracking-wider"
          >
            Description
          </label>
          <textarea
            id="movie-description"
            name="description"
            rows={3}
            value={form.description}
            onChange={handleChange}
            placeholder="Short synopsis..."
            className="w-full bg-[#15151C] text-sm text-zinc-100 placeholder:text-zinc-500 border border-white/10 rounded-xl p-3 focus:border-[#E11D48] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Input
            id="movie-genre"
            name="genre"
            label="Genres (comma-separated)"
            value={form.genre}
            onChange={handleChange}
            placeholder="Action, Sci-Fi"
            required
          />
          <Input
            id="movie-duration"
            name="duration"
            type="number"
            label="Duration (min)"
            value={form.duration}
            onChange={handleChange}
            placeholder="150"
          />
          <Input
            id="movie-release"
            name="releaseDate"
            type="date"
            label="Release Date"
            value={form.releaseDate}
            onChange={handleChange}
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Select
            id="movie-status"
            name="status"
            label="Release Status"
            value={form.status}
            onChange={handleChange}
          >
            <option value="coming_soon">Coming Soon</option>
            <option value="now_showing">Now Showing</option>
            <option value="expired">Expired</option>
          </Select>
          <Select
            id="movie-booking-status"
            name="bookingStatus"
            label="Booking Status"
            value={form.bookingStatus}
            onChange={handleChange}
          >
            <option value="closed">Closed</option>
            <option value="open">Open</option>
          </Select>
        </div>

        <Input
          id="movie-trailer"
          name="trailerUrl"
          type="url"
          label="Trailer URL"
          value={form.trailerUrl}
          onChange={handleChange}
          placeholder="https://www.youtube.com/watch?v=..."
        />

        <div className="space-y-2">
          <Input
            id="movie-poster-url"
            name="posterUrl"
            type="url"
            label="Poster URL or Upload"
            value={form.posterUrl}
            onChange={handleChange}
            placeholder="https://..."
          />
          <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-xs font-medium text-zinc-200 hover:border-white/25 cursor-pointer">
            <LuUpload className="w-4 h-4 text-[#E11D48]" />
            <span>{uploading ? "Uploading poster..." : "Upload Poster File"}</span>
            <input
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
        </div>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/[0.08]">
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting || uploading}>
            {submitting ? (
              <>
                <LuRefreshCw className="w-4 h-4 animate-spin" />
                Saving...
              </>
            ) : movie ? (
              "Update Movie"
            ) : (
              "Create Movie"
            )}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default MovieForm;
