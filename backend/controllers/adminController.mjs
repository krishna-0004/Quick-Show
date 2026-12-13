import { Movie } from "../models/Movie.mjs";
import { Schedule } from "../models/Schedule.mjs";
import { Booking } from "../models/Booking.mjs";
import { Payment } from "../models/Payment.mjs";
import { User } from "../models/user-model.mjs";
import mongoose from "mongoose";
import { bumpCacheVersion, deleteCacheKey } from "../utils/cache.mjs";

function parsePagination(query, defaultLimit = 20) {
  const page = Math.max(1, Number(query?.page || 1));
  const limit = Math.min(100, Math.max(1, Number(query?.limit || defaultLimit)));
  return { page, limit, skip: (page - 1) * limit };
}

export const getDashboardSummary = async (req, res, next) => {
  try {
    const [movieCount, showCount, userCount, bookingAgg, paymentAgg, dailyRevenue] =
      await Promise.all([
        Movie.countDocuments(),
        Schedule.countDocuments(),
        User.countDocuments(),
        Booking.aggregate([
          { $match: { bookingStatus: "confirmed" } },
          {
            $group: {
              _id: null,
              totalBookings: { $sum: 1 },
              totalSeats: { $sum: { $size: "$seats" } },
            },
          },
        ]),
        Payment.aggregate([
          { $match: { status: "success" } },
          { $group: { _id: null, totalRevenue: { $sum: "$amount" } } },
        ]),
        Payment.aggregate([
          { $match: { status: "success" } },
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
              revenue: { $sum: "$amount" },
              count: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
          { $limit: 14 },
        ]),
      ]);

    res.status(200).json({
      success: true,
      summary: {
        totalMovies: movieCount,
        totalShows: showCount,
        totalUsers: userCount,
        totalBookings: bookingAgg[0]?.totalBookings || 0,
        totalSeatsBooked: bookingAgg[0]?.totalSeats || 0,
        totalRevenue: paymentAgg[0]?.totalRevenue || 0,
        dailyRevenue: dailyRevenue.map((d) => ({
          date: d._id,
          revenue: d.revenue,
          bookings: d.count,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getSchedules = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);

    const [schedules, total] = await Promise.all([
      Schedule.aggregate([
        { $sort: { date: -1, startTime: 1 } },
        { $skip: skip },
        { $limit: limit },
        {
          $lookup: {
            from: "movies",
            localField: "movieId",
            foreignField: "_id",
            as: "movie",
          },
        },
        { $unwind: { path: "$movie", preserveNullAndEmptyArrays: true } },
        {
          $lookup: {
            from: "bookings",
            let: { sid: "$_id" },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ["$scheduleId", "$$sid"] },
                  bookingStatus: "confirmed",
                },
              },
              {
                $project: {
                  seatCount: { $size: "$seats" },
                  amountPaid: { $ifNull: ["$amountPaid", 0] },
                },
              },
            ],
            as: "confirmedBookings",
          },
        },
        {
          $project: {
            _id: 1,
            movieTitle: { $ifNull: ["$movie.title", "Deleted Movie"] },
            date: 1,
            startTime: 1,
            endTime: 1,
            totalSeats: { $sum: "$seatCategories.totalSeats" },
            bookedSeats: { $sum: "$confirmedBookings.seatCount" },
            totalRevenue: { $sum: "$confirmedBookings.amountPaid" },
          },
        },
      ]),
      Schedule.countDocuments(),
    ]);

    res.json({
      success: true,
      schedules,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (error) {
    next(error);
  }
};

export const getSeatMapDetails = async (req, res, next) => {
  try {
    const { scheduleId } = req.params;

    const schedule = await Schedule.findById(scheduleId)
      .populate("movieId", "title duration language")
      .lean();

    if (!schedule) {
      return res
        .status(404)
        .json({ success: false, message: "Schedule not found" });
    }

    const bookings = await Booking.find({
      scheduleId: new mongoose.Types.ObjectId(scheduleId),
      bookingStatus: "confirmed",
    })
      .populate("userId", "name email")
      .lean();

    const bookingIds = bookings.map((b) => b._id);
    const payments = bookingIds.length
      ? await Payment.find({ bookingId: { $in: bookingIds } })
          .select("bookingId transactionId amount status")
          .lean()
      : [];

    const paymentMap = new Map(
      payments.map((p) => [p.bookingId.toString(), p])
    );

    const seatDetails = bookings.flatMap((b) => {
      const pay = paymentMap.get(b._id.toString());
      return b.seats.map((seat) => ({
        seatNumber: seat,
        userName: b.userId?.name || "Unknown User",
        email: b.userId?.email || "N/A",
        bookingId: b._id,
        paymentId: pay?.transactionId || "N/A",
        amountPaid: pay?.amount || b.amountPaid || 0,
        category: b.category,
        status: pay?.status || b.paymentStatus,
      }));
    });

    res.json({
      success: true,
      movieTitle: schedule.movieId?.title || "Deleted Movie",
      showTime: `${schedule.startTime} - ${schedule.endTime}`,
      date: schedule.date,
      seatCategories: schedule.seatCategories,
      bookedSeats: seatDetails,
    });
  } catch (error) {
    next(error);
  }
};

export const getBookings = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);

    const [bookings, total] = await Promise.all([
      Booking.find()
        .populate("userId", "name email")
        .populate({
          path: "scheduleId",
          select: "date startTime endTime movieId",
          populate: { path: "movieId", select: "title" },
        })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Booking.countDocuments(),
    ]);

    const formatted = bookings.map((b) => ({
      bookingId: b._id,
      user: b.userId?.name || "Unknown",
      email: b.userId?.email,
      movie: b.scheduleId?.movieId?.title || "Deleted Movie",
      date: b.scheduleId?.date,
      startTime: b.scheduleId?.startTime,
      endTime: b.scheduleId?.endTime,
      category: b.category,
      seats: b.seats,
      amount: b.amountPaid,
      bookingStatus: b.bookingStatus,
      paymentStatus: b.paymentStatus,
      refundRequired: Boolean(b.refundRequired),
    }));

    res.json({
      success: true,
      bookings: formatted,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (error) {
    next(error);
  }
};

export const getPayments = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);

    const [payments, total] = await Promise.all([
      Payment.find()
        .populate("userId", "name email")
        .populate({
          path: "bookingId",
          select: "scheduleId",
          populate: {
            path: "scheduleId",
            select: "movieId",
            populate: { path: "movieId", select: "title" },
          },
        })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Payment.countDocuments(),
    ]);

    const formatted = payments.map((p) => ({
      transactionId: p.transactionId,
      provider: p.provider,
      amount: p.amount,
      status: p.status,
      user: p.userId?.name || "Unknown",
      movie: p.bookingId?.scheduleId?.movieId?.title || "Deleted Movie",
      bookingId: p.bookingId?._id,
      date: p.createdAt,
    }));

    res.json({
      success: true,
      payments: formatted,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (error) {
    next(error);
  }
};

export const getUsers = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);

    const [users, total] = await Promise.all([
      User.aggregate([
        { $sort: { createdAt: -1 } },
        { $skip: skip },
        { $limit: limit },
        {
          $lookup: {
            from: "bookings",
            let: { uid: "$_id" },
            pipeline: [
              { $match: { $expr: { $eq: ["$userId", "$$uid"] } } },
              {
                $project: {
                  bookingStatus: 1,
                  amountPaid: { $ifNull: ["$amountPaid", 0] },
                },
              },
            ],
            as: "bookings",
          },
        },
        {
          $addFields: {
            totalBookings: { $size: "$bookings" },
            totalAmountSpent: {
              $sum: {
                $map: {
                  input: {
                    $filter: {
                      input: "$bookings",
                      as: "b",
                      cond: { $eq: ["$$b.bookingStatus", "confirmed"] },
                    },
                  },
                  as: "b",
                  in: "$$b.amountPaid",
                },
              },
            },
          },
        },
        {
          $project: {
            _id: 0,
            userId: "$_id",
            name: 1,
            email: 1,
            role: 1,
            totalBookings: 1,
            totalAmountSpent: 1,
          },
        },
      ]),
      User.countDocuments(),
    ]);

    res.json({
      success: true,
      users,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (error) {
    next(error);
  }
};

export const toggleMovieBookingStatus = async (req, res, next) => {
  try {
    const movie = await Movie.findById(req.params.id);
    if (!movie)
      return res
        .status(404)
        .json({ success: false, message: "Movie not found" });

    movie.bookingStatus = movie.bookingStatus === "open" ? "closed" : "open";
    await movie.save();

    await deleteCacheKey(`movie:${movie._id.toString()}`);
    await bumpCacheVersion("movies");

    res.json({
      success: true,
      message: `Booking ${
        movie.bookingStatus === "open" ? "opened" : "closed"
      } for ${movie.title}`,
      movie,
    });
  } catch (error) {
    next(error);
  }
};
