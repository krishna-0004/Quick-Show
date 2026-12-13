import mongoose from "mongoose";
import dotenv from "dotenv";
dotenv.config();

import { Booking } from "../models/Booking.mjs";
import { Schedule } from "../models/Schedule.mjs"; // <-- important!
import { ConnectRedis } from "../config/redis.mjs";
import { checkLockedSeats, unlockSeats } from "../utils/seatLock.mjs";

const LOCK_TTL_SECONDS = parseInt(process.env.BOOKING_LOCK_TTL_SECONDS || "300", 10);

export const cleanupExpiredLocks = async () => {
  const cutoff = new Date(Date.now() - LOCK_TTL_SECONDS * 1000);

  // Find expired locked bookings
  const expired = await Booking.find({
    bookingStatus: "locked",
    lockedAt: { $lt: cutoff },
  }).populate("scheduleId");

  if (!expired.length) {
    console.log("No expired locks found");
    return;
  }

  console.log(`Cleaning up ${expired.length} expired locks`);

  ConnectRedis();

  for (const booking of expired) {
    let stillHeldByThisBooking = false;

    if (booking.scheduleId && booking.seats.length && booking.category) {
      try {
        const activeLocks = await checkLockedSeats(
          booking.scheduleId._id,
          booking.seats,
          booking.category
        );
        stillHeldByThisBooking = activeLocks.some(
          (l) => booking.lockedBy && l.owner === booking.lockedBy
        );

        await unlockSeats(
          booking.scheduleId._id,
          booking.seats,
          booking.category,
          booking.lockedBy || null
        );
      } catch (err) {
        console.error(`Failed to unlock seats for booking ${booking._id}:`, err);
      }
    }

    if (!stillHeldByThisBooking) {
      // Update MongoDB booking status
      booking.bookingStatus = "cancelled";
      booking.paymentStatus = "failed";
      try {
        await booking.save();
        console.log(`Booking ${booking._id} cancelled due to expired lock`);
      } catch (err) {
        console.error(`Failed to update booking ${booking._id}:`, err);
      }
    }
  }
};
