// controllers/scheduleController.mjs
import { Schedule } from "../models/Schedule.mjs";
import { Movie } from "../models/Movie.mjs";
import { Payment } from "../models/Payment.mjs";
import { Booking } from "../models/Booking.mjs";
import { generateSeats } from "../utils/seatGenerator.mjs";
import { getLocks } from "../utils/seatLock.mjs";
import {
  getCacheVersion,
  bumpCacheVersion,
  getCachedJson,
  setCachedJson,
  deleteCacheKey,
  stableQueryString,
} from "../utils/cache.mjs";

const timeToMinutes = (timeStr) => {
  const [hours, minutes] = timeStr.split(":").map(Number);
  return hours * 60 + minutes;
};

const isOverlap = (start1, end1, start2, end2) => {
  return start1 < end2 && start2 < end1;
};

export const createSchedule = async (req, res, next) => {
  try {
    const { movieId, date, startTime, endTime, seatCategories } = req.body;

    if (!movieId || !date || !startTime || !endTime || !seatCategories) {
      return res.status(400).json({ success: false, message: "All fields are required" });
    }

    const movie = await Movie.findById(movieId).lean();
    if (!movie) return res.status(404).json({ success: false, message: "Movie not found" });

    const newStart = timeToMinutes(startTime);
    const newEnd = timeToMinutes(endTime);
    if (newEnd <= newStart) {
      return res.status(400).json({ success: false, message: "End time must be after start time" });
    }

    const existingSchedules = await Schedule.find({ date: new Date(date) })
      .select("startTime endTime")
      .lean();

    for (const s of existingSchedules) {
      const sStart = timeToMinutes(s.startTime);
      const sEnd = timeToMinutes(s.endTime);
      if (isOverlap(newStart, newEnd, sStart, sEnd)) {
        return res.status(400).json({ success: false, message: "Showtime conflict detected" });
      }
    }

    const categories = seatCategories.map((cat) => {
      const seats = generateSeats(cat.rows, cat.cols);
      return {
        ...cat,
        totalSeats: seats.length,
        availableSeats: seats.length,
        seats,
      };
    });

    const schedule = await Schedule.create({
      movieId,
      date: new Date(date),
      startTime,
      endTime,
      seatCategories: categories,
    });

    await bumpCacheVersion("schedules");
    res.status(201).json({ success: true, schedule });
  } catch (err) {
    next(err);
  }
};

export const getSchedules = async (req, res, next) => {
  try {
    const qObj = req.validatedQuery || req.query;
    const { movieId, date } = qObj;
    const page = Math.max(1, Number(qObj.page || 1));
    const limit = Math.min(100, Math.max(1, Number(qObj.limit || 50)));
    const skip = (page - 1) * limit;

    const version = await getCacheVersion("schedules");
    const rawKey = `schedules:list:v${version}:${stableQueryString({ ...qObj, page, limit })}`;
    const cached = await getCachedJson(rawKey);
    if (cached) return res.json(cached);

    const filter = {};
    if (movieId) filter.movieId = movieId;
    if (date) filter.date = new Date(date);

    const [schedules, total] = await Promise.all([
      Schedule.find(filter)
        .select("-seatCategories.seats")
        .populate("movieId", "title poster")
        .sort({ date: 1, startTime: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Schedule.countDocuments(filter),
    ]);

    const response = {
      success: true,
      count: schedules.length,
      schedules,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };

    await setCachedJson(rawKey, response, 30);
    res.json(response);
  } catch (err) {
    next(err);
  }
};

export const getScheduleById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const rawKey = `schedule:${id}`;
    let schedule = await getCachedJson(rawKey);

    if (!schedule) {
      schedule = await Schedule.findById(id)
        .populate("movieId", "title poster")
        .lean();
      if (!schedule) {
        return res.status(404).json({ success: false, message: "Schedule not found" });
      }
      await setCachedJson(rawKey, schedule, 30);
    }

    // Merge real-time Redis seat locks so UI reflects active holds immediately
    let liveLocks = {};
    try {
      liveLocks = await getLocks(id);
    } catch {
      liveLocks = {};
    }

    const lockedSeats = Object.keys(liveLocks);
    res.json({ success: true, schedule, lockedSeats });
  } catch (err) {
    next(err);
  }
};

export const updateSchedule = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { movieId, date, startTime, endTime, seatCategories } = req.body;

    const schedule = await Schedule.findById(id);
    if (!schedule) return res.status(404).json({ success: false, message: "Schedule not found" });

    const newDate = date || schedule.date.toISOString().slice(0, 10);
    const newStartTime = startTime || schedule.startTime;
    const newEndTime = endTime || schedule.endTime;

    const newStart = timeToMinutes(newStartTime);
    const newEnd = timeToMinutes(newEndTime);
    if (newEnd <= newStart) {
      return res.status(400).json({ success: false, message: "End time must be after start time" });
    }

    const existingSchedules = await Schedule.find({
      date: new Date(newDate),
      _id: { $ne: id },
    })
      .select("startTime endTime")
      .lean();

    for (const s of existingSchedules) {
      const sStart = timeToMinutes(s.startTime);
      const sEnd = timeToMinutes(s.endTime);
      if (isOverlap(newStart, newEnd, sStart, sEnd)) {
        return res.status(400).json({ success: false, message: "Showtime conflict detected" });
      }
    }

    if (movieId) schedule.movieId = movieId;
    schedule.date = new Date(newDate);
    schedule.startTime = newStartTime;
    schedule.endTime = newEndTime;

    if (seatCategories) {
      const hasActiveBookings = Boolean(
        await Booking.exists({
          scheduleId: id,
          bookingStatus: { $in: ["confirmed", "locked"] },
        })
      );
      const existingByType = new Map(
        schedule.seatCategories.map((c) => [c.type, c])
      );
      const incomingTypes = new Set(seatCategories.map((c) => c.type));

      for (const existingCat of schedule.seatCategories) {
        const catHasBookedSeats = existingCat.seats.some((s) => s.isBooked);
        if ((catHasBookedSeats || hasActiveBookings) && !incomingTypes.has(existingCat.type)) {
          return res.status(409).json({
            success: false,
            message: `Cannot remove seat category "${existingCat.type}" with existing bookings`,
          });
        }
      }

      const updatedCategories = [];
      for (const cat of seatCategories) {
        const existingCat = existingByType.get(cat.type);
        const catHasBookedSeats = existingCat?.seats?.some((s) => s.isBooked) || false;

        if (existingCat && (catHasBookedSeats || hasActiveBookings)) {
          if (cat.rows !== existingCat.rows || cat.cols !== existingCat.cols) {
            return res.status(409).json({
              success: false,
              message: `Cannot resize seat category "${cat.type}" with existing bookings`,
            });
          }
          updatedCategories.push({
            type: existingCat.type,
            price: cat.price,
            rows: existingCat.rows,
            cols: existingCat.cols,
            totalSeats: existingCat.totalSeats,
            availableSeats: existingCat.availableSeats,
            seats: existingCat.seats,
          });
        } else {
          const seats = generateSeats(cat.rows, cat.cols);
          updatedCategories.push({
            ...cat,
            totalSeats: seats.length,
            availableSeats: seats.length,
            seats,
          });
        }
      }

      schedule.seatCategories = updatedCategories;
    }

    await schedule.save();
    await deleteCacheKey(`schedule:${id}`);
    await bumpCacheVersion("schedules");

    res.json({ success: true, schedule });
  } catch (err) {
    next(err);
  }
};

export const deleteSchedule = async (req, res, next) => {
  try {
    const { id } = req.params;
    const schedule = await Schedule.findByIdAndDelete(id);

    if (!schedule) return res.status(404).json({ success: false, message: "Schedule not found" });

    await deleteCacheKey(`schedule:${id}`);
    await bumpCacheVersion("schedules");

    res.json({ success: true, message: "Schedule deleted successfully" });
  } catch (err) {
    next(err);
  }
};

export const getScheduleSummary = async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
    const skip = (page - 1) * limit;

    const [schedules, total] = await Promise.all([
      Schedule.find()
        .populate("movieId", "title")
        .sort({ date: -1, startTime: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Schedule.countDocuments(),
    ]);

    const scheduleIds = schedules.map((s) => s._id);

    // Single aggregation replaces 1 + N queries
    const bookingAgg = scheduleIds.length
      ? await Booking.aggregate([
          {
            $match: {
              scheduleId: { $in: scheduleIds },
              bookingStatus: "confirmed",
            },
          },
          {
            $group: {
              _id: { scheduleId: "$scheduleId", category: "$category" },
              bookedSeats: { $sum: { $size: "$seats" } },
              totalAmount: { $sum: { $ifNull: ["$amountPaid", 0] } },
            },
          },
        ])
      : [];

    const statsMap = new Map();
    for (const row of bookingAgg) {
      statsMap.set(`${row._id.scheduleId.toString()}:${row._id.category}`, row);
    }

    const summary = schedules.map((schedule) => ({
      scheduleId: schedule._id,
      movieTitle: schedule.movieId?.title || "Deleted Movie",
      date: schedule.date,
      startTime: schedule.startTime,
      endTime: schedule.endTime,
      categorySummary: schedule.seatCategories.map((cat) => {
        const stats = statsMap.get(`${schedule._id.toString()}:${cat.type}`);
        return {
          type: cat.type,
          bookedSeats: stats?.bookedSeats || 0,
          totalSeats: cat.totalSeats,
          totalAmount: stats?.totalAmount || 0,
        };
      }),
    }));

    res.json({
      success: true,
      summary,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (err) {
    next(err);
  }
};

export const getScheduleSeatMap = async (req, res, next) => {
  try {
    const { scheduleId } = req.params;

    const schedule = await Schedule.findById(scheduleId)
      .populate("movieId", "title")
      .lean();
    if (!schedule) return res.status(404).json({ success: false, message: "Schedule not found" });

    const bookings = await Booking.find({
      scheduleId,
      bookingStatus: "confirmed",
    })
      .populate("userId", "name email")
      .lean();

    const payments = bookings.length
      ? await Payment.find({ bookingId: { $in: bookings.map((b) => b._id) } })
          .select("bookingId transactionId")
          .lean()
      : [];

    const paymentByBookingId = new Map(
      payments.map((p) => [p.bookingId.toString(), p.transactionId])
    );

    const seatBookingMap = new Map();
    for (const booking of bookings) {
      for (const seatNum of booking.seats) {
        seatBookingMap.set(`${booking.category}:${seatNum}`, {
          bookingId: booking._id,
          user: booking.userId,
          amountPaid: booking.amountPaid,
          paymentId: paymentByBookingId.get(booking._id.toString()) || null,
        });
      }
    }

    const seatMap = schedule.seatCategories.map((cat) => ({
      type: cat.type,
      price: cat.price,
      seats: cat.seats.map((seat) => {
        const bookingInfo = seatBookingMap.get(`${cat.type}:${seat.seatNumber}`);
        return bookingInfo
          ? { seatNumber: seat.seatNumber, isBooked: true, booking: bookingInfo }
          : { seatNumber: seat.seatNumber, isBooked: false, booking: null };
      }),
    }));

    res.json({
      success: true,
      schedule: {
        scheduleId: schedule._id,
        movieTitle: schedule.movieId?.title || "Deleted Movie",
        date: schedule.date,
        startTime: schedule.startTime,
        endTime: schedule.endTime,
        seatMap,
      },
    });
  } catch (err) {
    next(err);
  }
};
