import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";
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
let user;
let userToken;
let movie;
let schedule;

function signWebhookBody(rawBody, secret = process.env.RAZORPAY_WEBHOOK_SECRET) {
  return crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
}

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

  user = await User.create({
    googleId: "g-webhook-user",
    name: "Webhook User",
    email: "webhook@quickshow.test",
    role: "user",
  });
  userToken = signTestAccessToken(user);

  movie = await Movie.create({
    title: "Webhook Movie",
    genre: ["Thriller"],
    releaseDate: new Date("2027-02-01"),
    poster: { url: "https://example.com/w.jpg", public_id: "test/w" },
    status: "now_showing",
    bookingStatus: "open",
  });

  schedule = await Schedule.create({
    movieId: movie._id,
    date: new Date("2027-07-01T00:00:00.000Z"),
    startTime: "19:00",
    endTime: "21:30",
    seatCategories: [
      {
        type: "prime",
        price: 250,
        rows: 2,
        cols: 4,
        totalSeats: 8,
        availableSeats: 8,
        seats: [],
      },
    ],
  });
});

test("razorpayWebhook fails safely with 503/500 JSON when RAZORPAY_WEBHOOK_SECRET is missing", async () => {
  const savedSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  delete process.env.RAZORPAY_WEBHOOK_SECRET;

  try {
    const rawBody = JSON.stringify({ event: "payment.captured", payload: {} });
    const res = await fetch(`${serverHandle.baseUrl}/api/payment/razorpay/webhook`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": "abc",
      },
      body: rawBody,
    });
    assert.equal(res.status, 503);
    const data = await res.json();
    assert.match(data.message, /not configured/i);
  } finally {
    process.env.RAZORPAY_WEBHOOK_SECRET = savedSecret;
  }
});

test("razorpayWebhook rejects missing or invalid signature with 400", async () => {
  const rawBody = JSON.stringify({ event: "payment.captured", payload: {} });

  const resMissing = await fetch(
    `${serverHandle.baseUrl}/api/payment/razorpay/webhook`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: rawBody,
    }
  );
  assert.equal(resMissing.status, 400);

  const resWrongLen = await fetch(
    `${serverHandle.baseUrl}/api/payment/razorpay/webhook`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": "short",
      },
      body: rawBody,
    }
  );
  assert.equal(resWrongLen.status, 400);
});

test("duplicate webhook deliveries confirm once and stay idempotent (200)", async () => {
  const orderId = "order_wh_dup_1";
  const paymentId = "pay_wh_dup_1";
  const booking = await Booking.create({
    userId: user._id,
    scheduleId: schedule._id,
    category: "prime",
    seats: ["A1", "A2"],
    amountExpected: 500,
    amountPaid: 0,
    bookingStatus: "locked",
    paymentStatus: "pending",
    providerOrderId: orderId,
    lockedAt: new Date(),
  });

  const payload = JSON.stringify({
    event: "payment.captured",
    payload: {
      payment: {
        entity: {
          id: paymentId,
          order_id: orderId,
          amount: 50000,
          currency: "INR",
          status: "captured",
        },
      },
    },
  });
  const sig = signWebhookBody(payload);

  const res1 = await fetch(`${serverHandle.baseUrl}/api/payment/razorpay/webhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-razorpay-signature": sig },
    body: payload,
  });
  assert.equal(res1.status, 200);

  // Clear Redis idempotency cache to verify DB-level idempotency too
  await deleteRedisTestKeys(redis);

  const res2 = await fetch(`${serverHandle.baseUrl}/api/payment/razorpay/webhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-razorpay-signature": sig },
    body: payload,
  });
  assert.equal(res2.status, 200);

  const payments = await Payment.find({ bookingId: booking._id });
  assert.equal(payments.length, 1);

  const updatedSchedule = await Schedule.findById(schedule._id);
  const cat = updatedSchedule.seatCategories.find((c) => c.type === "prime");
  assert.equal(cat.availableSeats, 6);
});

test("simultaneous webhook and /confirm requests both succeed without WriteConflict or double booking", async () => {
  const paymentController = await import("../controllers/paymentController.mjs");
  const orderId = "order_wh_race_1";
  const paymentId = "pay_wh_race_1";
  const booking = await Booking.create({
    userId: user._id,
    scheduleId: schedule._id,
    category: "prime",
    seats: ["B1", "B2"],
    amountExpected: 500,
    amountPaid: 0,
    bookingStatus: "locked",
    paymentStatus: "pending",
    providerOrderId: orderId,
    lockedAt: new Date(),
  });

  paymentController.setRazorpayClientForTests({
    payments: {
      fetch: async () => ({
        id: paymentId,
        order_id: orderId,
        amount: 50000,
        currency: "INR",
        status: "captured",
      }),
    },
  });

  const webhookRaw = JSON.stringify({
    event: "payment.captured",
    payload: {
      payment: {
        entity: {
          id: paymentId,
          order_id: orderId,
          amount: 50000,
          currency: "INR",
          status: "captured",
        },
      },
    },
  });
  const webhookSig = signWebhookBody(webhookRaw);
  const checkoutSig = signCheckout(orderId, paymentId);

  try {
    const [whRes, confirmRes] = await Promise.all([
      fetch(`${serverHandle.baseUrl}/api/payment/razorpay/webhook`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-razorpay-signature": webhookSig,
        },
        body: webhookRaw,
      }),
      fetch(`${serverHandle.baseUrl}/api/payment/confirm`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({
          bookingId: booking._id.toString(),
          orderId,
          paymentId,
          signature: checkoutSig,
        }),
      }),
    ]);

    assert.equal(whRes.status, 200);
    assert.equal(confirmRes.status, 200);

    const payments = await Payment.find({ bookingId: booking._id });
    assert.equal(payments.length, 1);

    const updatedSchedule = await Schedule.findById(schedule._id);
    const cat = updatedSchedule.seatCategories.find((c) => c.type === "prime");
    assert.equal(cat.availableSeats, 6);
  } finally {
    paymentController.setRazorpayClientForTests(null);
  }
});
