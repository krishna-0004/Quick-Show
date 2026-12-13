import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  connectTestInfra,
  closeTestInfra,
  deleteRedisTestKeys,
  startTestServer,
  signTestAccessToken,
} from "./helpers/testEnv.mjs";
import { User } from "../models/user-model.mjs";
import { Movie } from "../models/Movie.mjs";
import { Schedule } from "../models/Schedule.mjs";
import { Booking } from "../models/Booking.mjs";
import { Payment } from "../models/Payment.mjs";
import { confirmBookingInternal } from "../controllers/bookingController.mjs";

let redis;
let serverHandle;
let owner;
let other;
let ownerToken;
let otherToken;
let movie;
let futureSchedule;
let nearSchedule;

before(async () => {
  const infra = await connectTestInfra();
  redis = infra.redis;
  serverHandle = await startTestServer();
});

after(async () => {
  if (serverHandle) await serverHandle.close();
  await closeTestInfra(redis);
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Movie.deleteMany({}),
    Schedule.deleteMany({}),
    Booking.deleteMany({}),
    Payment.deleteMany({}),
    deleteRedisTestKeys(redis),
  ]);

  owner = await User.create({
    googleId: "g-cancel-1",
    name: "Cancel Owner",
    email: "cancel1@quickshow.test",
    role: "user",
  });
  other = await User.create({
    googleId: "g-cancel-2",
    name: "Cancel Other",
    email: "cancel2@quickshow.test",
    role: "user",
  });
  ownerToken = signTestAccessToken(owner);
  otherToken = signTestAccessToken(other);

  movie = await Movie.create({
    title: "Cancel Test Film",
    genre: ["Drama"],
    releaseDate: new Date("2027-04-01"),
    poster: { url: "https://example.com/c.jpg", public_id: "test/c" },
    status: "now_showing",
    bookingStatus: "open",
  });

  futureSchedule = await Schedule.create({
    movieId: movie._id,
    date: new Date("2027-09-01T00:00:00.000Z"),
    startTime: "18:00",
    endTime: "20:30",
    seatCategories: [
      {
        type: "prime",
        price: 300,
        rows: 2,
        cols: 4,
        totalSeats: 8,
        availableSeats: 8,
        seats: [],
      },
    ],
  });

  // Show starting 1 hour from now (within 4-hour cutoff)
  const oneHourLater = new Date(Date.now() + 60 * 60 * 1000);
  const hh = String(oneHourLater.getHours()).padStart(2, "0");
  const mm = String(oneHourLater.getMinutes()).padStart(2, "0");
  const dateOnly = new Date(oneHourLater);
  dateOnly.setHours(0, 0, 0, 0);

  nearSchedule = await Schedule.create({
    movieId: movie._id,
    date: dateOnly,
    startTime: `${hh}:${mm}`,
    endTime: `${hh}:${mm}`,
    seatCategories: [
      {
        type: "prime",
        price: 300,
        rows: 2,
        cols: 4,
        totalSeats: 8,
        availableSeats: 8,
        seats: [],
      },
    ],
  });
});

async function makeConfirmedBooking(sched, seats = ["A1", "A2"], idx = 1) {
  const b = await Booking.create({
    userId: owner._id,
    scheduleId: sched._id,
    category: "prime",
    seats,
    amountExpected: seats.length * 300,
    amountPaid: 0,
    bookingStatus: "locked",
    paymentStatus: "pending",
    providerOrderId: `order_cancel_${idx}`,
    lockedAt: new Date(),
  });
  await confirmBookingInternal({
    bookingId: b._id,
    userId: owner._id,
    amount: seats.length * 300,
    provider: "razorpay",
    transactionId: `pay_cancel_${idx}`,
  });
  return Booking.findById(b._id);
}

test("cancelBooking rejects non-owner with 403", async () => {
  const booking = await makeConfirmedBooking(futureSchedule, ["A1", "A2"], 1);

  const res = await fetch(
    `${serverHandle.baseUrl}/api/booking/cancel/${booking._id.toString()}`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${otherToken}` },
    }
  );
  assert.equal(res.status, 403);

  const reloaded = await Booking.findById(booking._id);
  assert.equal(reloaded.bookingStatus, "confirmed");
});

test("cancelBooking blocks cancellation within 4 hours of showtime", async () => {
  const booking = await makeConfirmedBooking(nearSchedule, ["A1"], 2);

  const res = await fetch(
    `${serverHandle.baseUrl}/api/booking/cancel/${booking._id.toString()}`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${ownerToken}` },
    }
  );
  assert.equal(res.status, 400);

  const reloaded = await Booking.findById(booking._id);
  assert.equal(reloaded.bookingStatus, "confirmed");
});

test("cancelBooking updates bookingStatus to cancelled and releases seats in Schedule (preventing double-release)", async () => {
  const booking = await makeConfirmedBooking(futureSchedule, ["A1", "A2"], 3);

  const beforeSched = await Schedule.findById(futureSchedule._id);
  assert.equal(beforeSched.seatCategories[0].availableSeats, 6);

  const res = await fetch(
    `${serverHandle.baseUrl}/api/booking/cancel/${booking._id.toString()}`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${ownerToken}` },
    }
  );
  assert.equal(res.status, 200);

  const reloaded = await Booking.findById(booking._id);
  assert.equal(reloaded.bookingStatus, "cancelled");

  const afterSched = await Schedule.findById(futureSchedule._id);
  const primeCat = afterSched.seatCategories[0];
  assert.equal(primeCat.availableSeats, 8);
  assert.equal(primeCat.seats.find((s) => s.seatNumber === "A1").isBooked, false);
  assert.equal(primeCat.seats.find((s) => s.seatNumber === "A2").isBooked, false);

  // Second cancel should return 400 and NOT increment availableSeats beyond 8
  const res2 = await fetch(
    `${serverHandle.baseUrl}/api/booking/cancel/${booking._id.toString()}`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${ownerToken}` },
    }
  );
  assert.equal(res2.status, 400);

  const finalSched = await Schedule.findById(futureSchedule._id);
  assert.equal(finalSched.seatCategories[0].availableSeats, 8);
});
