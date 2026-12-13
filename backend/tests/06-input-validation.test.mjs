import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import http from "http";
import {
  connectTestInfra,
  closeTestInfra,
  deleteRedisTestKeys,
  startTestServer,
  signTestAccessToken,
} from "./helpers/testEnv.mjs";
import { User } from "../models/user-model.mjs";
import { Movie } from "../models/Movie.mjs";
import { applySecurity } from "../middlewares/security.mjs";

let redis;
let serverHandle;
let regularUser;
let adminUser;
let userToken;
let adminToken;
let movie;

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
    deleteRedisTestKeys(redis),
  ]);

  regularUser = await User.create({
    googleId: "g-val-user",
    name: "Val User",
    email: "valuser@quickshow.test",
    role: "user",
  });
  adminUser = await User.create({
    googleId: "g-val-admin",
    name: "Val Admin",
    email: "valadmin@quickshow.test",
    role: "admin",
  });
  userToken = signTestAccessToken(regularUser);
  adminToken = signTestAccessToken(adminUser);

  movie = await Movie.create({
    title: "Validation Movie",
    genre: ["Action"],
    releaseDate: new Date("2027-05-01"),
    poster: { url: "https://example.com/v.jpg", public_id: "test/v" },
    status: "now_showing",
    bookingStatus: "open",
  });
});

test("sanitizers run AFTER express.json() and strip XSS and Mongo $ operators from req.body", async () => {
  // Use the real app security pipeline on an echo endpoint to prove sanitizer runs after body parsing
  const securityMod = await import("../middlewares/security.mjs");
  assert.equal(
    typeof securityMod.applyInputSanitizers,
    "function",
    "security.mjs must export applyInputSanitizers to run after express.json()"
  );

  const testApp = express();
  securityMod.applySecurity(testApp);
  testApp.use(express.json());
  securityMod.applyInputSanitizers(testApp);
  testApp.post("/echo", (req, res) => res.json({ body: req.body }));

  const srv = http.createServer(testApp);
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const port = srv.address().port;

  try {
    const res = await fetch(`http://127.0.0.1:${port}/echo`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: '<script>alert("xss")</script>Movie',
        filter: { $gt: "" },
      }),
    });
    const data = await res.json();
    assert.equal(data.body.name.includes("<script>"), false);
    assert.equal("$gt" in (data.body.filter || {}), false);
  } finally {
    await new Promise((r) => srv.close(r));
  }
});

test("Zod validation rejects malformed ObjectIds, invalid category, negative price, and rows > 26 with 400", async () => {
  // Invalid movie ObjectId should return 400 instead of 500 CastError
  const badMovieIdRes = await fetch(`${serverHandle.baseUrl}/api/movie/not-an-objectid`);
  assert.equal(badMovieIdRes.status, 400);

  // Invalid booking lock payload
  const badLockRes = await fetch(`${serverHandle.baseUrl}/api/booking/lock`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${userToken}`,
    },
    body: JSON.stringify({
      scheduleId: "bad-id",
      category: "vip",
      seats: [],
    }),
  });
  assert.equal(badLockRes.status, 400);

  // Invalid schedule creation (rows > 26 and negative price)
  const badScheduleRes = await fetch(`${serverHandle.baseUrl}/api/show`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      movieId: movie._id.toString(),
      date: "2027-09-10",
      startTime: "18:00",
      endTime: "20:30",
      seatCategories: [{ type: "prime", price: -50, rows: 30, cols: 10 }],
    }),
  });
  assert.equal(badScheduleRes.status, 400);
});

test("CORS blocks disallowed origins and rejects localhost:5173 in production unless configured", async () => {
  const prevEnv = process.env.NODE_ENV;
  const prevFrontend = process.env.FRONTEND_URL;
  process.env.NODE_ENV = "production";
  process.env.FRONTEND_URL = "https://quickshow.example.com";

  const corsApp = express();
  applySecurity(corsApp);
  corsApp.get("/ping", (_req, res) => res.json({ ok: true }));

  const srv = http.createServer(corsApp);
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const port = srv.address().port;

  try {
    const allowedRes = await fetch(`http://127.0.0.1:${port}/ping`, {
      headers: { Origin: "https://quickshow.example.com" },
    });
    assert.equal(
      allowedRes.headers.get("access-control-allow-origin"),
      "https://quickshow.example.com"
    );

    const localhostProdRes = await fetch(`http://127.0.0.1:${port}/ping`, {
      headers: { Origin: "http://localhost:5173" },
    });
    assert.equal(
      localhostProdRes.headers.get("access-control-allow-origin"),
      null,
      "localhost:5173 must not be allowed in production unless explicitly configured"
    );

    const evilRes = await fetch(`http://127.0.0.1:${port}/ping`, {
      headers: { Origin: "https://evil.example" },
    });
    assert.equal(evilRes.headers.get("access-control-allow-origin"), null);
  } finally {
    process.env.NODE_ENV = prevEnv;
    process.env.FRONTEND_URL = prevFrontend;
    await new Promise((r) => srv.close(r));
  }
});
