// bookingController.mjs
import mongoose from "mongoose";
import { Booking } from "../models/Booking.mjs";
import { Payment } from "../models/Payment.mjs";
import { Schedule } from "../models/Schedule.mjs";
import { getRedis } from "../config/redis.mjs";
import { unlockSeats } from "../utils/seatLock.mjs";

import crypto from "crypto";

const RELEASE_MUTEX_LUA = `
  if redis.call("GET", KEYS[1]) == ARGV[1] then
    return redis.call("DEL", KEYS[1])
  end
  return 0
`;

async function acquireConfirmMutex(redis, lockKey, lockToken) {
  const maxAttempts = 40;
  for (let i = 0; i < maxAttempts; i++) {
    const acquired = await redis.set(lockKey, lockToken, "PX", 15000, "NX");
    if (acquired === "OK") return true;
    await new Promise((resolve) => setTimeout(resolve, 75));
  }
  return false;
}

/**
 * Confirm booking internally (used by webhook or manual confirm)
 * - Idempotent via distributed Redis mutex + DB state check
 * - Updates Booking, Schedule seats, Payment
 */
async function confirmBookingInternal({ bookingId, userId, amount, provider, transactionId }) {
  const redis = getRedis();
  const prefix = process.env.REDIS_KEY_PREFIX || "";
  const idempotencyKey = `${prefix}booking:confirm:${bookingId}`;
  const mutexKey = `${prefix}booking:confirm:lock:${bookingId}`;
  const lockToken = crypto.randomUUID();

  // Fast-path idempotency check
  const alreadyProcessed = await redis.get(idempotencyKey);
  if (alreadyProcessed) {
    const existing = await Booking.findOne({ _id: bookingId, userId });
    return { alreadyConfirmed: true, booking: existing };
  }

  const acquired = await acquireConfirmMutex(redis, mutexKey, lockToken);
  if (!acquired) {
    throw new Error("Confirmation already in progress, please retry");
  }

  let booking;
  let alreadyConfirmed = false;
  let refundRequired = false;
  let refundReason = null;
  const lockTtlMs =
    parseInt(process.env.BOOKING_LOCK_TTL_SECONDS || "300", 10) * 1000;

  const session = await mongoose.startSession();
  try {
    // Re-check idempotency after acquiring mutex (in case a concurrent request just finished)
    if (await redis.get(idempotencyKey)) {
      const existing = await Booking.findOne({ _id: bookingId, userId });
      return {
        alreadyConfirmed: existing?.bookingStatus === "confirmed",
        refundRequired: Boolean(existing?.refundRequired),
        reason: existing?.refundReason || null,
        booking: existing,
      };
    }

    await session.withTransaction(async () => {
      booking = await Booking.findOne({ _id: bookingId, userId }).session(session);
      if (!booking) throw new Error("Booking not found");

      if (booking.bookingStatus === "confirmed" && booking.paymentStatus === "success") {
        alreadyConfirmed = true;
        return;
      }

      if (booking.refundRequired || booking.paymentStatus === "refund_required") {
        refundRequired = true;
        refundReason = booking.refundReason || "Seat lock expired; flagged for refund";
        return;
      }

      // Use Math.abs to avoid tiny floating point mismatch
      if (Math.abs(amount - booking.amountExpected) > 0.01) {
        throw new Error(`Amount mismatch. Expected: ${booking.amountExpected}, Got: ${amount}`);
      }

      const lockExpired =
        booking.lockedAt && Date.now() - new Date(booking.lockedAt).getTime() > lockTtlMs;

      if (booking.bookingStatus === "cancelled" || lockExpired) {
        refundRequired = true;
        refundReason =
          booking.bookingStatus === "cancelled"
            ? "Booking was cancelled after lock expiry; payment flagged for refund"
            : "Seat lock expired before payment confirmation; payment flagged for refund";
      } else if (booking.bookingStatus !== "locked") {
        throw new Error("Booking not in locked state");
      } else {
        // Atomically book seats in MongoDB ONLY if all requested seats are still unbooked
        const bookedSchedule = await Schedule.findOneAndUpdate(
          {
            _id: booking.scheduleId,
            seatCategories: {
              $elemMatch: {
                type: booking.category,
                availableSeats: { $gte: booking.seats.length },
                seats: {
                  $not: {
                    $elemMatch: {
                      seatNumber: { $in: booking.seats },
                      isBooked: true,
                    },
                  },
                },
                $and: booking.seats.map((sn) => ({
                  seats: { $elemMatch: { seatNumber: sn, isBooked: false } },
                })),
              },
            },
          },
          {
            $set: { "seatCategories.$[cat].seats.$[seat].isBooked": true },
            $inc: { "seatCategories.$[cat].availableSeats": -booking.seats.length },
          },
          {
            session,
            new: true,
            arrayFilters: [
              { "cat.type": booking.category },
              { "seat.seatNumber": { $in: booking.seats }, "seat.isBooked": false },
            ],
          }
        );

        if (!bookedSchedule) {
          refundRequired = true;
          refundReason = "Seats are no longer available; payment flagged for refund";
        }
      }

      if (refundRequired) {
        booking.bookingStatus = "cancelled";
        booking.paymentStatus = "refund_required";
        booking.refundRequired = true;
        booking.refundReason = refundReason;
        booking.amountPaid = amount;
        await booking.save({ session });

        const existingPayment = await Payment.findOne({
          $or: [{ bookingId }, { transactionId }],
        }).session(session);
        if (!existingPayment) {
          await Payment.create(
            [
              {
                bookingId,
                userId,
                amount,
                provider,
                transactionId,
                status: "refund_required",
              },
            ],
            { session }
          );
        }
        return;
      }

      // Update booking as confirmed
      booking.bookingStatus = "confirmed";
      booking.paymentStatus = "success";
      booking.amountPaid = amount;
      booking.confirmedAt = new Date();
      await booking.save({ session });

      // Save payment record only if not already exists
      const existingPayment = await Payment.findOne({
        $or: [{ bookingId }, { transactionId }],
      }).session(session);
      if (!existingPayment) {
        await Payment.create([{
          bookingId,
          userId,
          amount,
          provider,
          transactionId,
          status: "success",
        }], { session });
      }
    });

    // After transaction: mark idempotent + unlock Redis seats (category-aware & owner-checked)
    if (booking) {
      await redis.set(idempotencyKey, "done", "EX", 3600);
      if (!alreadyConfirmed) {
        await unlockSeats(
          booking.scheduleId,
          booking.seats,
          booking.category,
          booking.lockedBy || null
        );
      }
    }

    return { alreadyConfirmed, refundRequired, reason: refundReason, booking };
  } catch (err) {
    console.error("confirmBookingInternal error:", err);
    throw err;
  } finally {
    session.endSession();
    try {
      await redis.eval(RELEASE_MUTEX_LUA, 1, mutexKey, lockToken);
    } catch (releaseErr) {
      console.error("Failed to release confirm mutex:", releaseErr);
    }
  }
}

export { confirmBookingInternal };

export const getUserBookings = async (req, res) => {
  try {
    const bookings = await Booking.find({
      userId: req.user._id,
      bookingStatus: "confirmed",
    })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate({
        path: "scheduleId",
        populate: { path: "movieId", select: "title poster duration language" },
      })
      .lean();

    // 🔹 Merge date + startTime → proper JS Date
    const formatted = bookings.map((b) => {
      if (b.scheduleId) {
        const { date, startTime } = b.scheduleId;

        if (date && startTime) {
          const [hours, minutes] = startTime.split(":").map(Number);
          const showDate = new Date(date); // base day
          showDate.setHours(hours, minutes, 0, 0);

          b.scheduleId.showDateTime = showDate;
        }
      }
      return b;
    });

    res.json({ success: true, bookings: formatted });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Failed to fetch bookings" });
  }
};


export const cancelBooking = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: "Invalid booking ID" });
  }

  try {
    const booking = await Booking.findById(id).populate("scheduleId");
    if (!booking) return res.status(404).json({ message: "Booking not found" });

    if (!booking.userId.equals(req.user._id)) {
      return res.status(403).json({ message: "Forbidden: not your booking" });
    }

    if (booking.bookingStatus === "cancelled") {
      return res.status(400).json({ message: "Booking is already cancelled" });
    }

    if (booking.bookingStatus === "locked") {
      const updatedLocked = await Booking.findOneAndUpdate(
        { _id: id, userId: req.user._id, bookingStatus: "locked" },
        { $set: { bookingStatus: "cancelled", paymentStatus: "failed" } },
        { new: true }
      );
      if (!updatedLocked) {
        return res.status(400).json({ message: "Booking state changed" });
      }
      if (booking.scheduleId && booking.seats.length && booking.category) {
        await unlockSeats(
          booking.scheduleId._id || booking.scheduleId,
          booking.seats,
          booking.category,
          booking.lockedBy || null
        );
      }
      return res.json({
        success: true,
        message: "Booking cancelled successfully",
        booking: updatedLocked,
      });
    }

    if (!booking.scheduleId) {
      return res.status(400).json({ message: "Associated schedule not found" });
    }

    const [hh, mm] = booking.scheduleId.startTime.split(":").map(Number);
    const showTime = new Date(booking.scheduleId.date);
    showTime.setHours(hh, mm, 0, 0);
    const diffHours = (showTime - new Date()) / (1000 * 60 * 60);

    if (diffHours < 4) {
      return res.status(400).json({
        message: "Booking cannot be cancelled within 4 hours of showtime.",
      });
    }

    let cancelledBooking = null;
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        cancelledBooking = await Booking.findOneAndUpdate(
          { _id: id, userId: req.user._id, bookingStatus: "confirmed" },
          { $set: { bookingStatus: "cancelled" } },
          { session, new: true }
        );
        if (!cancelledBooking) return;

        await Schedule.findOneAndUpdate(
          {
            _id: booking.scheduleId._id,
            "seatCategories.type": booking.category,
          },
          {
            $set: { "seatCategories.$[cat].seats.$[seat].isBooked": false },
            $inc: {
              "seatCategories.$[cat].availableSeats": booking.seats.length,
            },
          },
          {
            session,
            arrayFilters: [
              { "cat.type": booking.category },
              { "seat.seatNumber": { $in: booking.seats }, "seat.isBooked": true },
            ],
          }
        );
      });
    } finally {
      session.endSession();
    }

    if (!cancelledBooking) {
      return res.status(400).json({ message: "Booking is already cancelled" });
    }

    res.json({
      success: true,
      message: "Booking cancelled successfully",
      booking: cancelledBooking,
    });
  } catch (err) {
    res.status(500).json({ message: "Error cancelling booking", error: err.message });
  }
};