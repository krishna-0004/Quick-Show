import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";
import {
  connectTestInfra,
  closeTestInfra,
  deleteRedisTestKeys,
  startTestServer,
  signTestAccessToken,
  REDIS_TEST_PREFIX,
} from "./helpers/testEnv.mjs";
import { User } from "../models/user-model.mjs";
import { Movie } from "../models/Movie.mjs";
import { Schedule } from "../models/Schedule.mjs";
import { Booking } from "../models/Booking.mjs";
import { Payment } from "../models/Payment.mjs";

let redis;
let serverHandle;
let userA;
let userB;
let tokenA;
let tokenB;
let movie;
let schedule;

function signCheckout(orderId, paymentId) {
  return crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
}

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

  userA = await User.create({
    googleId: "g-seat-a",
    name: "User A",
    email: "seata@quickshow.test",
    role: "user",
  });
  userB = await User.create({
    googleId: "g-seat-b",
    name: "User B",
    email: "seatb@quickshow.test",
    role: "user",
  });
  tokenA = signTestAccessToken(userA);
  tokenB = signTestAccessToken(userB);

  movie = await Movie.create({
    title: "Seat Lock Movie",
    genre: ["Sci-Fi"],
    releaseDate: new Date("2027-03-01"),
    poster: { url: "https://example.com/s.jpg", public_id: "test/s" },
    status: "now_showing",
    bookingStatus: "open",
  });

  schedule = await Schedule.create({
    movieId: movie._id,
    date: new Date("2027-08-01T00:00:00.000Z"),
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
});

test("postLock rejects already-booked seats in MongoDB", async () => {
  // Mark A1 booked in DB
  await Schedule.updateOne(
    { _id: schedule._id },
    {
      $set: { "seatCategories.$[c].seats.$[s].isBooked": true },
      $inc: { "seatCategories.$[c].availableSeats": -1 },
    },
    {
      arrayFilters: [{ "c.type": "prime" }, { "s.seatNumber": "A1" }],
    }
  );

  const res = await fetch(`${serverHandle.baseUrl}/api/booking/lock`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${tokenA}`,
    },
    body: JSON.stringify({
      scheduleId: schedule._id.toString(),
      category: "prime",
      seats: ["A1"],
    }),
  });
  assert.equal(res.status, 409);
});

test("postLock rejects duplicate seats in the same request", async () => {
  const res = await fetch(`${serverHandle.baseUrl}/api/booking/lock`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${tokenA}`,
    },
    body: JSON.stringify({
      scheduleId: schedule._id.toString(),
      category: "prime",
      seats: ["A2", "A2"],
    }),
  });
  assert.equal(res.status, 400);
});

test("each Redis seat lock has its own independent expiry (locking A2 does not reset A1 TTL)", async () => {
  const { lockSeats } = await import("../utils/seatLock.mjs");

  const lock1 = await lockSeats(
    schedule._id.toString(),
    ["A1"],
    "prime",
    "owner-a",
    3
  );
  assert.equal(lock1.success, true);

  const keyA1 = `${REDIS_TEST_PREFIX}lock:schedule:${schedule._id.toString()}:prime:A1`;
  const initialTtlA1 = await redis.pttl(keyA1);
  assert.ok(initialTtlA1 > 0 && initialTtlA1 <= 3000, `Expected per-seat key ${keyA1} with <=3000ms TTL, got ${initialTtlA1}`);

  await new Promise((r) => setTimeout(r, 1200));

  const lock2 = await lockSeats(
    schedule._id.toString(),
    ["A2"],
    "prime",
    "owner-b",
    30
  );
  assert.equal(lock2.success, true);

  const afterTtlA1 = await redis.pttl(keyA1);
  assert.ok(
    afterTtlA1 < initialTtlA1 && afterTtlA1 <= 2200,
    `A1 TTL should keep counting down independently (was ${initialTtlA1}, now ${afterTtlA1})`
  );
});

test("concurrent lock requests for the same seat allow only 1 winner", async () => {
  const attempts = Array.from({ length: 8 }, (_, idx) =>
    fetch(`${serverHandle.baseUrl}/api/booking/lock`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idx % 2 === 0 ? tokenA : tokenB}`,
      },
      body: JSON.stringify({
        scheduleId: schedule._id.toString(),
        category: "prime",
        seats: ["B1"],
      }),
    })
  );

  const responses = await Promise.all(attempts);
  const statuses = responses.map((r) => r.status);
  assert.equal(statuses.filter((s) => s === 200).length, 1);
  assert.equal(statuses.filter((s) => s === 409).length, 7);
});

test("confirmBookingInternal unlocks category-aware Redis seat keys", async () => {
  const paymentController = await import("../controllers/paymentController.mjs");
  const { getLocks } = await import("../utils/seatLock.mjs");

  const lockRes = await fetch(`${serverHandle.baseUrl}/api/booking/lock`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${tokenA}`,
    },
    body: JSON.stringify({
      scheduleId: schedule._id.toString(),
      category: "prime",
      seats: ["A3"],
    }),
  });
  assert.equal(lockRes.status, 200);
  const { bookingId } = await lockRes.json();

  const locksBefore = await getLocks(schedule._id.toString());
  assert.ok(locksBefore["prime:A3"], "Expected prime:A3 lock to exist in Redis before confirm");

  const orderId = "order_unlock_1";
  const paymentId = "pay_unlock_1";
  await Booking.findByIdAndUpdate(bookingId, { providerOrderId: orderId });

  paymentController.setRazorpayClientForTests({
    payments: {
      fetch: async () => ({
        id: paymentId,
        order_id: orderId,
        amount: 30000,
        currency: "INR",
        status: "captured",
      }),
    },
  });

  try {
    const confirmRes = await fetch(`${serverHandle.baseUrl}/api/payment/confirm`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({
        bookingId,
        orderId,
        paymentId,
        signature: signCheckout(orderId, paymentId),
      }),
    });
    assert.equal(confirmRes.status, 200);

    const keyA3 = `${REDIS_TEST_PREFIX}lock:schedule:${schedule._id.toString()}:prime:A3`;
    assert.equal(await redis.exists(keyA3), 0);
  } finally {
    paymentController.setRazorpayClientForTests(null);
  }
});

test("postLock rolls back Redis locks if Booking.create fails", async () => {
  const originalCreate = Booking.create.bind(Booking);
  Booking.create = async () => {
    throw new Error("Simulated DB failure");
  };

  try {
    const res = await fetch(`${serverHandle.baseUrl}/api/booking/lock`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({
        scheduleId: schedule._id.toString(),
        category: "prime",
        seats: ["B2"],
      }),
    });
    assert.equal(res.status, 500);

    const keyB2 = `${REDIS_TEST_PREFIX}lock:schedule:${schedule._id.toString()}:prime:B2`;
    assert.equal(await redis.exists(keyB2), 0);
  } finally {
    Booking.create = originalCreate;
  }

  // Subsequent lock by User B should succeed immediately
  const retryRes = await fetch(`${serverHandle.baseUrl}/api/booking/lock`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${tokenB}`,
    },
    body: JSON.stringify({
      scheduleId: schedule._id.toString(),
      category: "prime",
      seats: ["B2"],
    }),
  });
  assert.equal(retryRes.status, 200);
});

test("payment arriving after lock expiry when seat was booked by someone else never double-books and flags for refund", async () => {
  const paymentController = await import("../controllers/paymentController.mjs");

  // User A locked B3 10 minutes ago (expired) and got an order
  const orderA = "order_late_A";
  const paymentA = "pay_late_A";
  const bookingA = await Booking.create({
    userId: userA._id,
    scheduleId: schedule._id,
    category: "prime",
    seats: ["B3"],
    amountExpected: 300,
    amountPaid: 0,
    bookingStatus: "locked",
    paymentStatus: "pending",
    providerOrderId: orderA,
    lockedAt: new Date(Date.now() - 10 * 60 * 1000),
    lockedBy: `${userA._id.toString()}:old`,
  });

  // User B locks and confirms B3 cleanly first
  const lockB = await fetch(`${serverHandle.baseUrl}/api/booking/lock`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${tokenB}`,
    },
    body: JSON.stringify({
      scheduleId: schedule._id.toString(),
      category: "prime",
      seats: ["B3"],
    }),
  });
  assert.equal(lockB.status, 200);
  const { bookingId: bookingBId } = await lockB.json();
  const orderB = "order_valid_B";
  const paymentB = "pay_valid_B";
  await Booking.findByIdAndUpdate(bookingBId, { providerOrderId: orderB });

  paymentController.setRazorpayClientForTests({
    payments: {
      fetch: async (pid) => ({
        id: pid,
        order_id: pid === paymentB ? orderB : orderA,
        amount: 30000,
        currency: "INR",
        status: "captured",
      }),
    },
  });

  try {
    const confirmB = await fetch(`${serverHandle.baseUrl}/api/payment/confirm`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenB}`,
      },
      body: JSON.stringify({
        bookingId: bookingBId,
        orderId: orderB,
        paymentId: paymentB,
        signature: signCheckout(orderB, paymentB),
      }),
    });
    assert.equal(confirmB.status, 200);

    // Now User A's late confirm arrives after expiry & after B booked the seat
    const confirmA = await fetch(`${serverHandle.baseUrl}/api/payment/confirm`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({
        bookingId: bookingA._id.toString(),
        orderId: orderA,
        paymentId: paymentA,
        signature: signCheckout(orderA, paymentA),
      }),
    });
    assert.equal(confirmA.status, 409);
    const bodyA = await confirmA.json();
    assert.equal(bodyA.refundRequired, true);

    const reloadedA = await Booking.findById(bookingA._id);
    assert.equal(reloadedA.bookingStatus, "cancelled");
    assert.equal(reloadedA.paymentStatus, "refund_required");
    assert.equal(reloadedA.refundRequired, true);

    const paymentDocA = await Payment.findOne({ bookingId: bookingA._id });
    assert.ok(paymentDocA);
    assert.equal(paymentDocA.status, "refund_required");

    // Seat count decremented only ONCE (8 -> 7, never 6)
    const updatedSched = await Schedule.findById(schedule._id);
    const primeCat = updatedSched.seatCategories.find((c) => c.type === "prime");
    assert.equal(primeCat.availableSeats, 7);
  } finally {
    paymentController.setRazorpayClientForTests(null);
  }
});

test("atomic MongoDB seat update prevents double booking even when two bookings race to confirm the same seat", async () => {
  const { confirmBookingInternal } = await import("../controllers/bookingController.mjs");

  const booking1 = await Booking.create({
    userId: userA._id,
    scheduleId: schedule._id,
    category: "prime",
    seats: ["B4"],
    amountExpected: 300,
    amountPaid: 0,
    bookingStatus: "locked",
    paymentStatus: "pending",
    providerOrderId: "order_atomic_1",
    lockedAt: new Date(),
  });
  const booking2 = await Booking.create({
    userId: userB._id,
    scheduleId: schedule._id,
    category: "prime",
    seats: ["B4"],
    amountExpected: 300,
    amountPaid: 0,
    bookingStatus: "locked",
    paymentStatus: "pending",
    providerOrderId: "order_atomic_2",
    lockedAt: new Date(),
  });

  const [res1, res2] = await Promise.all([
    confirmBookingInternal({
      bookingId: booking1._id,
      userId: userA._id,
      amount: 300,
      provider: "razorpay",
      transactionId: "pay_atomic_1",
    }),
    confirmBookingInternal({
      bookingId: booking2._id,
      userId: userB._id,
      amount: 300,
      provider: "razorpay",
      transactionId: "pay_atomic_2",
    }),
  ]);

  const confirmedCount = [res1, res2].filter(
    (r) => !r.refundRequired && r.booking?.bookingStatus === "confirmed"
  ).length;
  const refundCount = [res1, res2].filter((r) => r.refundRequired === true).length;

  assert.equal(confirmedCount, 1);
  assert.equal(refundCount, 1);

  const updatedSched = await Schedule.findById(schedule._id);
  const primeCat = updatedSched.seatCategories.find((c) => c.type === "prime");
  assert.equal(primeCat.availableSeats, 7);
});
