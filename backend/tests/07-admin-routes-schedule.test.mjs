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
import { confirmBookingInternal } from "../controllers/bookingController.mjs";
import scheduleRoutes from "../routes/scheduleRoutes.mjs";

let redis;
let serverHandle;
let regularUser;
let adminUser;
let userToken;
let adminToken;
let movie;
let schedule;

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
    deleteRedisTestKeys(redis),
  ]);

  regularUser = await User.create({
    googleId: "g-adm-user",
    name: "Regular User",
    email: "admuser@quickshow.test",
    role: "user",
  });
  adminUser = await User.create({
    googleId: "g-adm-admin",
    name: "Admin User",
    email: "admadmin@quickshow.test",
    role: "admin",
  });
  userToken = signTestAccessToken(regularUser);
  adminToken = signTestAccessToken(adminUser);

  movie = await Movie.create({
    title: "Admin Route Movie",
    genre: ["Drama"],
    releaseDate: new Date("2027-06-01"),
    poster: { url: "https://example.com/a.jpg", public_id: "test/a" },
    status: "now_showing",
    bookingStatus: "open",
  });

  schedule = await Schedule.create({
    movieId: movie._id,
    date: new Date("2027-10-01T00:00:00.000Z"),
    startTime: "14:00",
    endTime: "16:30",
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

test("scheduleRoutes registers /admin/* routes BEFORE /:id", () => {
  const routePaths = scheduleRoutes.stack
    .filter((layer) => layer.route)
    .map((layer) => layer.route.path);

  const adminSummaryIdx = routePaths.indexOf("/admin/summary");
  const adminSeatsIdx = routePaths.indexOf("/admin/:scheduleId/seats");
  const byIdIdx = routePaths.indexOf("/:id");

  assert.notEqual(adminSummaryIdx, -1);
  assert.notEqual(adminSeatsIdx, -1);
  assert.notEqual(byIdIdx, -1);
  assert.ok(
    adminSummaryIdx < byIdIdx && adminSeatsIdx < byIdIdx,
    `Admin routes must precede /:id in stack order, got: ${JSON.stringify(routePaths)}`
  );
});

test("admin schedule endpoints handle schedules whose movie was deleted without crashing", async () => {
  await Movie.deleteOne({ _id: movie._id });

  const summaryRes = await fetch(`${serverHandle.baseUrl}/api/show/admin/summary`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(summaryRes.status, 200);
  const summaryBody = await summaryRes.json();
  assert.equal(summaryBody.success, true);
  assert.equal(summaryBody.summary[0].movieTitle, "Deleted Movie");

  const seatsRes = await fetch(
    `${serverHandle.baseUrl}/api/show/admin/${schedule._id.toString()}/seats`,
    {
      headers: { Authorization: `Bearer ${adminToken}` },
    }
  );
  assert.equal(seatsRes.status, 200);
});

test("updateSchedule preserves booked seats when editing time/price and rejects resizing categories with bookings", async () => {
  // Confirm a booking for seats A1, A2
  const b = await Booking.create({
    userId: regularUser._id,
    scheduleId: schedule._id,
    category: "prime",
    seats: ["A1", "A2"],
    amountExpected: 600,
    amountPaid: 0,
    bookingStatus: "locked",
    paymentStatus: "pending",
    providerOrderId: "order_edit_sched_1",
    lockedAt: new Date(),
  });
  await confirmBookingInternal({
    bookingId: b._id,
    userId: regularUser._id,
    amount: 600,
    provider: "razorpay",
    transactionId: "pay_edit_sched_1",
  });

  // 1. Editing time/price with matching dimensions must preserve booked seats & availableSeats=6
  const editTimeRes = await fetch(
    `${serverHandle.baseUrl}/api/show/${schedule._id.toString()}`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        startTime: "15:00",
        endTime: "17:30",
        seatCategories: [{ type: "prime", price: 350, rows: 2, cols: 4 }],
      }),
    }
  );
  assert.equal(editTimeRes.status, 200);

  const afterTimeEdit = await Schedule.findById(schedule._id);
  const primeCat = afterTimeEdit.seatCategories.find((c) => c.type === "prime");
  assert.equal(primeCat.price, 350);
  assert.equal(primeCat.availableSeats, 6, "availableSeats must remain 6, not reset to 8");
  assert.equal(primeCat.seats.find((s) => s.seatNumber === "A1").isBooked, true);
  assert.equal(primeCat.seats.find((s) => s.seatNumber === "A2").isBooked, true);

  // 2. Trying to resize rows/cols when bookings exist must be rejected with 409
  const resizeRes = await fetch(
    `${serverHandle.baseUrl}/api/show/${schedule._id.toString()}`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        seatCategories: [{ type: "prime", price: 350, rows: 1, cols: 2 }],
      }),
    }
  );
  assert.equal(resizeRes.status, 409);
});
