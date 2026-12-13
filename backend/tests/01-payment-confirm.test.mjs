import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";
import mongoose from "mongoose";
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

let redis;
let serverHandle;
let ownerUser;
let otherUser;
let ownerToken;
let otherToken;
let movie;
let schedule;

function makeSignature(orderId, paymentId, secret = process.env.RAZORPAY_KEY_SECRET) {
  return crypto
    .createHmac("sha256", secret)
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

  ownerUser = await User.create({
    googleId: "g-owner-1",
    name: "Owner User",
    email: "owner@quickshow.test",
    role: "user",
  });
  otherUser = await User.create({
    googleId: "g-other-2",
    name: "Other User",
    email: "other@quickshow.test",
    role: "user",
  });

  ownerToken = signTestAccessToken(ownerUser);
  otherToken = signTestAccessToken(otherUser);

  movie = await Movie.create({
    title: "Test Film",
    genre: ["Action"],
    releaseDate: new Date("2027-01-01"),
    poster: { url: "https://example.com/p.jpg", public_id: "test/p" },
    status: "now_showing",
    bookingStatus: "open",
  });

  schedule = await Schedule.create({
    movieId: movie._id,
    date: new Date("2027-06-15T00:00:00.000Z"),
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

async function createLockedBooking({
  userId = ownerUser._id,
  seats = ["A1", "A2"],
  amountExpected = 600,
  providerOrderId = "order_test_123",
} = {}) {
  return Booking.create({
    userId,
    scheduleId: schedule._id,
    category: "prime",
    seats,
    amountExpected,
    amountPaid: 0,
    bookingStatus: "locked",
    paymentStatus: "pending",
    providerOrderId,
    lockedAt: new Date(),
  });
}

test("confirmPayment rejects missing or invalid Razorpay signature", async () => {
  const booking = await createLockedBooking();
  const paymentId = "pay_test_sig_1";

  const resMissing = await fetch(`${serverHandle.baseUrl}/api/payment/confirm`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${ownerToken}`,
    },
    body: JSON.stringify({
      bookingId: booking._id.toString(),
      orderId: booking.providerOrderId,
      paymentId,
    }),
  });
  assert.equal(resMissing.status, 400);

  const resBadSig = await fetch(`${serverHandle.baseUrl}/api/payment/confirm`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${ownerToken}`,
    },
    body: JSON.stringify({
      bookingId: booking._id.toString(),
      orderId: booking.providerOrderId,
      paymentId,
      signature: "0".repeat(64),
    }),
  });
  assert.equal(resBadSig.status, 400);

  const unchanged = await Booking.findById(booking._id);
  assert.equal(unchanged.bookingStatus, "locked");
});

test("confirmPayment rejects non-owner even with valid signature", async () => {
  const booking = await createLockedBooking({ userId: ownerUser._id });
  const paymentId = "pay_test_owner_1";
  const signature = makeSignature(booking.providerOrderId, paymentId);

  const res = await fetch(`${serverHandle.baseUrl}/api/payment/confirm`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${otherToken}`,
    },
    body: JSON.stringify({
      bookingId: booking._id.toString(),
      orderId: booking.providerOrderId,
      paymentId,
      signature,
    }),
  });
  assert.equal(res.status, 403);

  const unchanged = await Booking.findById(booking._id);
  assert.equal(unchanged.bookingStatus, "locked");
});

test("confirmPayment rejects mismatched orderId", async () => {
  const booking = await createLockedBooking({ providerOrderId: "order_expected_1" });
  const wrongOrderId = "order_attacker_999";
  const paymentId = "pay_test_order_1";
  const signature = makeSignature(wrongOrderId, paymentId);

  const res = await fetch(`${serverHandle.baseUrl}/api/payment/confirm`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${ownerToken}`,
    },
    body: JSON.stringify({
      bookingId: booking._id.toString(),
      orderId: wrongOrderId,
      paymentId,
      signature,
    }),
  });
  assert.equal(res.status, 400);
});

test("confirmPayment rejects when verified Razorpay payment amount mismatches expected booking amount", async () => {
  const paymentController = await import("../controllers/paymentController.mjs");
  assert.equal(
    typeof paymentController.setRazorpayClientForTests,
    "function",
    "paymentController should expose setRazorpayClientForTests for test injection"
  );

  const booking = await createLockedBooking({ amountExpected: 600 });
  const paymentId = "pay_test_amt_mismatch";
  const signature = makeSignature(booking.providerOrderId, paymentId);

  paymentController.setRazorpayClientForTests({
    payments: {
      fetch: async () => ({
        id: paymentId,
        order_id: booking.providerOrderId,
        amount: 10000, // 100 INR instead of 600 INR
        currency: "INR",
        status: "captured",
      }),
    },
  });

  try {
    const res = await fetch(`${serverHandle.baseUrl}/api/payment/confirm`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ownerToken}`,
      },
      body: JSON.stringify({
        bookingId: booking._id.toString(),
        orderId: booking.providerOrderId,
        paymentId,
        signature,
      }),
    });
    assert.equal(res.status, 400);
    const unchanged = await Booking.findById(booking._id);
    assert.equal(unchanged.bookingStatus, "locked");
  } finally {
    paymentController.setRazorpayClientForTests(null);
  }
});

test("confirmPayment succeeds when owner, orderId, Razorpay signature, and amount all match", async () => {
  const paymentController = await import("../controllers/paymentController.mjs");
  assert.equal(typeof paymentController.setRazorpayClientForTests, "function");

  const booking = await createLockedBooking({ amountExpected: 600 });
  const paymentId = "pay_test_valid_1";
  const signature = makeSignature(booking.providerOrderId, paymentId);

  paymentController.setRazorpayClientForTests({
    payments: {
      fetch: async () => ({
        id: paymentId,
        order_id: booking.providerOrderId,
        amount: 60000, // 600 INR in paise
        currency: "INR",
        status: "captured",
      }),
    },
  });

  try {
    const res = await fetch(`${serverHandle.baseUrl}/api/payment/confirm`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ownerToken}`,
      },
      body: JSON.stringify({
        bookingId: booking._id.toString(),
        orderId: booking.providerOrderId,
        paymentId,
        signature,
      }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);

    const updated = await Booking.findById(booking._id);
    assert.equal(updated.bookingStatus, "confirmed");
    assert.equal(updated.amountPaid, 600);
  } finally {
    paymentController.setRazorpayClientForTests(null);
  }
});
