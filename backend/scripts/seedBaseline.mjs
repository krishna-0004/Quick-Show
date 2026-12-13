import mongoose from "mongoose";
import Redis from "ioredis";
import { User } from "../models/user-model.mjs";
import { Movie } from "../models/Movie.mjs";
import { Schedule } from "../models/Schedule.mjs";
import { Booking } from "../models/Booking.mjs";
import { Payment } from "../models/Payment.mjs";
import { Review } from "../models/Review.mjs";

const MONGO_URL =
  process.env.MONGO_URL || "mongodb://127.0.0.1:27017/quickshow_baseline?replicaSet=rs0";
const DB_NAME = process.env.DB_NAME || "quickshow_baseline";
const REDIS_URL = process.env.REDIS_URL || "redis://127.0.0.1:6379";

function isLocalUrl(rawUrl) {
  try {
    const withoutProto = rawUrl.replace(/^(mongodb(\+srv)?|rediss?):\/\//i, "");
    const authority = withoutProto.split("/")[0].split("?")[0];
    const hostList = authority.includes("@") ? authority.split("@").pop() : authority;
    const hosts = hostList
      .split(",")
      .map((entry) => entry.trim().replace(/^\[([^\]]+)\](:\d+)?$/, "$1").split(":")[0].toLowerCase())
      .filter(Boolean);
    return (
      hosts.length > 0 &&
      hosts.every((h) => h === "127.0.0.1" || h === "localhost" || h === "::1")
    );
  } catch {
    return false;
  }
}

function oid(prefixHex, index) {
  const suffix = index.toString(16).padStart(6, "0");
  return new mongoose.Types.ObjectId(`${prefixHex}${suffix}`);
}

const GENRES = ["Action", "Sci-Fi", "Drama", "Thriller", "Comedy"];
const LANGUAGES = ["English", "Hindi", "Tamil", "Japanese"];
const TIME_SLOTS = [
  ["10:00", "12:30"],
  ["13:30", "16:00"],
  ["17:00", "19:30"],
  ["20:30", "23:00"],
];

async function seed() {
  if (!isLocalUrl(MONGO_URL) || !isLocalUrl(REDIS_URL)) {
    throw new Error("Refusing to seed non-local MongoDB or Redis.");
  }

  await mongoose.connect(MONGO_URL, { dbName: DB_NAME });
  const redis = new Redis(REDIS_URL);

  try {
    await Promise.all([
      User.deleteMany({}),
      Movie.deleteMany({}),
      Schedule.deleteMany({}),
      Booking.deleteMany({}),
      Payment.deleteMany({}),
      Review.deleteMany({}),
      redis.flushdb(),
    ]);

    const users = [
      {
        _id: oid("660000000000000000", 1),
        googleId: "seed-google-admin",
        name: "Seed Admin",
        email: "admin@quickshow.local",
        role: "admin",
        tokenVersion: 0,
      },
      ...Array.from({ length: 20 }, (_, i) => ({
        _id: oid("660000000000000000", i + 2),
        googleId: `seed-google-user-${i + 2}`,
        name: `Seed User ${i + 1}`,
        email: `user${i + 1}@quickshow.local`,
        role: "user",
        tokenVersion: 0,
      })),
    ];
    await User.insertMany(users);

    const movies = Array.from({ length: 25 }, (_, i) => {
      const idx = i + 1;
      const status =
        idx <= 15 ? "now_showing" : idx <= 23 ? "coming_soon" : "expired";
      return {
        _id: oid("661000000000000000", idx),
        title: `QuickShow Feature Film ${idx}`,
        description: `Deterministic baseline film entry ${idx} for performance benchmarking and testing.`,
        language: LANGUAGES[i % LANGUAGES.length],
        genre: [GENRES[i % GENRES.length], GENRES[(i + 1) % GENRES.length]],
        duration: 120 + (i % 5) * 15,
        releaseDate: new Date(Date.UTC(2026, 10, 1 + i)),
        trailerUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        poster: {
          url: "https://res.cloudinary.com/demo/image/upload/sample.jpg",
          public_id: `seed/movie-${idx}`,
        },
        rating: Number((3.8 + (i % 12) * 0.1).toFixed(1)),
        status,
        bookingStatus: status === "now_showing" ? "open" : "closed",
      };
    });
    await Movie.insertMany(movies);

    const schedules = [];
    for (let i = 0; i < 30; i++) {
      const movieIndex = (i % 15) + 1;
      const dayOffset = Math.floor(i / 4);
      const slot = TIME_SLOTS[i % TIME_SLOTS.length];
      const schedule = new Schedule({
        _id: oid("662000000000000000", i + 1),
        movieId: oid("661000000000000000", movieIndex),
        date: new Date(Date.UTC(2027, 5, 1 + dayOffset)),
        startTime: slot[0],
        endTime: slot[1],
        seatCategories: [
          { type: "prime", price: 350, rows: 4, cols: 16, totalSeats: 64, availableSeats: 64, seats: [] },
          { type: "classic", price: 200, rows: 10, cols: 10, totalSeats: 100, availableSeats: 100, seats: [] },
        ],
      });
      await schedule.validate();
      schedules.push(schedule);
    }

    const bookings = [];
    const payments = [];
    const baseTime = new Date("2026-12-01T10:00:00Z").getTime();

    for (let i = 0; i < 150; i++) {
      const schedule = schedules[i % schedules.length];
      const userId = users[1 + (i % 20)]._id;
      const categoryType = i % 2 === 0 ? "prime" : "classic";
      const cat = schedule.seatCategories.find((c) => c.type === categoryType);
      const seatOffset = Math.floor(i / schedules.length) * 2;
      const seatNumbers = [
        cat.seats[seatOffset].seatNumber,
        cat.seats[seatOffset + 1].seatNumber,
      ];
      const bookingId = oid("663000000000000000", i + 1);
      const expected = seatNumbers.length * cat.price;

      const isConfirmed = i < 120;
      const isLocked = i >= 120 && i < 140;
      const bookingStatus = isConfirmed
        ? "confirmed"
        : isLocked
          ? "locked"
          : "cancelled";

      if (isConfirmed) {
        for (const sn of seatNumbers) {
          const s = cat.seats.find((x) => x.seatNumber === sn);
          s.isBooked = true;
        }
        cat.availableSeats -= seatNumbers.length;
      }

      bookings.push({
        _id: bookingId,
        userId,
        scheduleId: schedule._id,
        category: categoryType,
        seats: seatNumbers,
        amountExpected: expected,
        amountPaid: isConfirmed ? expected : 0,
        bookingStatus,
        paymentStatus: isConfirmed ? "success" : isLocked ? "pending" : "failed",
        providerOrderId: `order_seed_${i + 1}`,
        lockedAt: new Date(baseTime + i * 60000),
        confirmedAt: isConfirmed ? new Date(baseTime + i * 60000 + 30000) : undefined,
      });

      if (isConfirmed) {
        payments.push({
          _id: oid("664000000000000000", i + 1),
          bookingId,
          userId,
          amount: expected,
          provider: "razorpay",
          transactionId: `pay_seed_${i + 1}`,
          status: "success",
        });
      }
    }

    await Schedule.insertMany(schedules);
    await Booking.insertMany(bookings);
    await Payment.insertMany(payments);

    console.log(
      JSON.stringify(
        {
          seeded: true,
          db: DB_NAME,
          users: users.length,
          movies: movies.length,
          schedules: schedules.length,
          bookings: bookings.length,
          payments: payments.length,
          sampleMovieId: movies[0]._id.toString(),
          sampleScheduleId: schedules[0]._id.toString(),
          sampleAdminId: users[0]._id.toString(),
          sampleUserId: users[1]._id.toString(),
        },
        null,
        2
      )
    );
  } finally {
    await redis.quit();
    await mongoose.disconnect();
  }
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
