import { Booking } from "../models/Booking.mjs";
import { Schedule } from "../models/Schedule.mjs";
import { lockSeats, checkLockedSeats, unlockSeats } from "../utils/seatLock.mjs";
import { combineShowDateTime } from "../utils/showTime.mjs";
import crypto from "crypto";

const CUTOFF_MINUTES = parseInt(process.env.BOOKING_CUTOFF_MINUTES || "90", 10);

export async function postLock(req, res, next) {
  let lockedInRedis = false;
  let ownerId = null;
  let scheduleId;
  let category;
  let seats;

  try {
    ({ scheduleId, category, seats } = req.body);
    const userId = req.user._id;

    if (!scheduleId || !category || !Array.isArray(seats) || seats.length === 0) {
      return res.status(400).json({ error: "Invalid payload" });
    }

    // Reject duplicate seats in request
    if (new Set(seats).size !== seats.length) {
      return res.status(400).json({ error: "Duplicate seats requested" });
    }

    // Fetch schedule
    const schedule = await Schedule.findById(scheduleId).lean();
    if (!schedule) return res.status(404).json({ error: "Schedule not found" });

    // Compute cutoff
    const showDate = combineShowDateTime(schedule.date, schedule.startTime);
    if (!showDate) {
      return res.status(400).json({ error: "Invalid schedule showtime" });
    }
    const cutoff = new Date(showDate.getTime() - CUTOFF_MINUTES * 60 * 1000);
    if (Date.now() > cutoff.getTime()) {
      return res.status(403).json({ error: "Booking closed for this show (cutoff passed)" });
    }

    // Validate category and seats
    const cat = schedule.seatCategories.find(c => c.type === category);
    if (!cat) return res.status(400).json({ error: "Invalid category" });

    const seatByNumber = new Map(cat.seats.map(s => [s.seatNumber, s]));
    const invalidSeats = seats.filter(s => !seatByNumber.has(s));
    if (invalidSeats.length) {
      return res.status(400).json({ error: "Invalid seat(s) requested", invalid: invalidSeats });
    }

    // Reject seats already booked in MongoDB
    const alreadyBookedSeats = seats.filter(s => seatByNumber.get(s)?.isBooked);
    if (alreadyBookedSeats.length) {
      return res.status(409).json({
        error: "Some seats already booked",
        bookedSeats: alreadyBookedSeats,
      });
    }

    // Check Redis locks for conflicts, category-aware
    const conflicts = await checkLockedSeats(scheduleId, seats, category);
    if (conflicts.length) {
      return res.status(409).json({ error: "Some seats already locked", conflicts });
    }

    // Generate unique ownerId
    ownerId = `${userId}:${Date.now()}:${crypto.randomUUID()}`;

    // Lock seats in Redis (per-seat TTL + category-aware)
    const lockRes = await lockSeats(scheduleId, seats, category, ownerId);
    if (!lockRes.success) {
      return res.status(409).json({ error: lockRes.message });
    }
    lockedInRedis = true;

    // Compute expected amount server-side
    const amountExpected = seats.length * cat.price;

    // Create DB booking; roll back Redis locks if DB write fails
    const booking = await Booking.create({
      userId,
      scheduleId,
      category,
      seats,
      amountExpected,
      amountPaid: 0,
      bookingStatus: "locked",
      paymentStatus: "pending",
      lockedAt: new Date(),
      lockedBy: ownerId,
    });

    return res.json({
      locked: true,
      expiresInSec: parseInt(process.env.BOOKING_LOCK_TTL_SECONDS || "300", 10),
      bookingId: booking._id,
      amountExpected,
      seats,
    });

  } catch (err) {
    if (lockedInRedis && scheduleId && category && Array.isArray(seats) && ownerId) {
      try {
        await unlockSeats(scheduleId, seats, category, ownerId);
      } catch (unlockErr) {
        console.error("Failed to rollback Redis locks after error:", unlockErr);
      }
    }
    console.error("postLock error:", err);
    next(err);
  }
}
