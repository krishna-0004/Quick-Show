import http from "http";
import os from "os";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { ConnectDB } from "../config/db.mjs";
import { ConnectRedis, getRedis } from "../config/redis.mjs";
import { Booking } from "../models/Booking.mjs";
import { Payment } from "../models/Payment.mjs";
import { Schedule } from "../models/Schedule.mjs";
import { Movie } from "../models/Movie.mjs";

const PORT = Number(process.env.BENCH_PORT || 4050);
const MONGO_URL =
  process.env.MONGO_URL || "mongodb://127.0.0.1:27017/quickshow_baseline?replicaSet=rs0";
const DB_NAME = process.env.DB_NAME || "quickshow_baseline";
const REDIS_URL = process.env.REDIS_URL || "redis://127.0.0.1:6379";

// Configure test-only local secrets and raised rate limits BEFORE importing app.mjs
process.env.PORT = String(PORT);
process.env.NODE_ENV = "production";
process.env.MONGO_URL = MONGO_URL;
process.env.DB_NAME = DB_NAME;
process.env.REDIS_URL = REDIS_URL;
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || "local_baseline_access_secret";
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || "local_baseline_refresh_secret";
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || "rzp_test_baseline";
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || "rzp_test_secret_baseline";
process.env.RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || "rzp_webhook_baseline";
process.env.FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:4173";

process.env.RATE_LIMIT_WINDOW_MS = "60000";
process.env.RATE_LIMIT_GLOBAL_MAX = "1000000";
process.env.RATE_LIMIT_AUTH_MAX = "1000000";
process.env.RATE_LIMIT_MOVIE_MAX = "1000000";
process.env.RATE_LIMIT_SCHEDULE_MAX = "1000000";
process.env.RATE_LIMIT_OAUTH_MAX = "1000000";
process.env.RATE_LIMIT_REFRESH_MAX = "1000000";

const SAMPLE_MOVIE_ID = "661000000000000000000001";
const SAMPLE_SCHEDULE_ID = "662000000000000000000001";
const ADMIN_USER_ID = "660000000000000000000001";
const REGULAR_USER_ID = "660000000000000000000002";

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

function median(values) {
  const nums = values.filter((v) => typeof v === "number" && Number.isFinite(v)).sort((a, b) => a - b);
  if (nums.length === 0) return null;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 === 1 ? nums[mid] : Number(((nums[mid - 1] + nums[mid]) / 2).toFixed(2));
}

function makeToken(userId, email, role) {
  return jwt.sign(
    { id: userId, email, role, tv: 0 },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: "30m" }
  );
}

async function runAutocannon(autocannon, opts) {
  return new Promise((resolve, reject) => {
    const instance = autocannon(opts, (err, result) => {
      if (err) return reject(err);
      resolve(result);
    });
    autocannon.track(instance, { renderProgressBar: false });
  });
}

function summarizeAutocannon(name, r) {
  const non2xx = r.non2xx || 0;
  const errors = (r.errors || 0) + (r.timeouts || 0) + non2xx;
  const total = r.requests?.total || 0;
  const errorRate = total > 0 ? Number(((errors / total) * 100).toFixed(2)) : 0;
  return {
    endpoint: name,
    totalRequests: total,
    rpsAvg: r.requests?.average ?? 0,
    latencyP50Ms: r.latency?.p50 ?? 0,
    latencyP90Ms: r.latency?.p90 ?? null,
    latencyP95Ms: r.latency?.p95 ?? null,
    latencyP97_5Ms: r.latency?.p97_5 ?? null,
    latencyP99Ms: r.latency?.p99 ?? 0,
    status2xx: r["2xx"] || 0,
    non2xx,
    errors: r.errors || 0,
    timeouts: r.timeouts || 0,
    errorRatePct: errorRate,
  };
}

async function profileMongoQueries() {
  const queries = [];

  const explainCursor = async (name, cursor) => {
    const start = performance.now();
    const exp = await cursor.explain("executionStats");
    const elapsedMs = Number((performance.now() - start).toFixed(2));
    const stats = exp.executionStats || {};
    const stage =
      exp.queryPlanner?.winningPlan?.inputStage?.stage ||
      exp.queryPlanner?.winningPlan?.stage ||
      "UNKNOWN";
    queries.push({
      name,
      stage,
      executionTimeMs: stats.executionTimeMillis ?? elapsedMs,
      totalDocsExamined: stats.totalDocsExamined ?? null,
      totalKeysExamined: stats.totalKeysExamined ?? null,
      nReturned: stats.nReturned ?? null,
    });
  };

  await explainCursor(
    "cleanupExpiredLocks: Booking.find({ bookingStatus: 'locked', lockedAt: { $lt: cutoff } })",
    Booking.find({ bookingStatus: "locked", lockedAt: { $lt: new Date() } })
  );

  await explainCursor(
    "razorpayWebhook: Booking.find({ providerOrderId })",
    Booking.find({ providerOrderId: "order_seed_50" })
  );

  await explainCursor(
    "getUserBookings: Booking.find({ userId, bookingStatus: 'confirmed' }).sort({ createdAt: -1 }).limit(5)",
    Booking.find({ userId: REGULAR_USER_ID, bookingStatus: "confirmed" })
      .sort({ createdAt: -1 })
      .limit(5)
  );

  await explainCursor(
    "createSchedule overlap: Schedule.find({ date })",
    Schedule.find({ date: new Date(Date.UTC(2027, 5, 1)) })
  );

  await explainCursor(
    "admin getBookings: Booking.find().sort({ createdAt: -1 })",
    Booking.find().sort({ createdAt: -1 })
  );

  await explainCursor(
    "admin getPayments: Payment.find().sort({ createdAt: -1 })",
    Payment.find().sort({ createdAt: -1 })
  );

  await explainCursor(
    "getMovies public: Movie.find({ status: 'now_showing' }).sort({ releaseDate: -1 })",
    Movie.find({ status: "now_showing" }).sort({ releaseDate: -1 })
  );

  // Measure N+1 getScheduleSummary pattern directly
  const n1Start = performance.now();
  const allSchedules = await Schedule.find().populate("movieId", "title").lean();
  await Promise.all(
    allSchedules.map((s) =>
      Booking.find({ scheduleId: s._id, bookingStatus: "confirmed" }).lean()
    )
  );
  const n1ElapsedMs = Number((performance.now() - n1Start).toFixed(2));
  queries.push({
    name: `getScheduleSummary N+1 pattern (1 + ${allSchedules.length} queries)`,
    stage: "N+1_APP_LOOP",
    executionTimeMs: n1ElapsedMs,
    totalDocsExamined: null,
    totalKeysExamined: null,
    nReturned: allSchedules.length,
  });

  return queries;
}

async function main() {
  if (!isLocalUrl(MONGO_URL) || !isLocalUrl(REDIS_URL)) {
    throw new Error("Refusing to benchmark against non-local MongoDB or Redis.");
  }

  let autocannon;
  try {
    ({ default: autocannon } = await import("autocannon"));
  } catch {
    console.error("autocannon is not installed. Run: npm install -D autocannon");
    process.exit(1);
  }

  await ConnectDB();
  await ConnectRedis();
  const { default: app } = await import("../app.mjs");

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(PORT, "127.0.0.1", resolve));

  const userToken = makeToken(REGULAR_USER_ID, "user1@quickshow.local", "user");
  const adminToken = makeToken(ADMIN_USER_ID, "admin@quickshow.local", "admin");
  const baseUrl = `http://127.0.0.1:${PORT}`;
  const RUNS_PER_TEST = 3;

  try {
    // Warm up Redis cache once for GET /api/movie so both cold and warm behavior are clear
    await fetch(`${baseUrl}/api/movie`);

    const benchmarks = [
      {
        name: "GET /api/health",
        opts: { url: `${baseUrl}/api/health`, connections: 20, duration: 10 },
      },
      {
        name: "GET /api/movie (Redis cached)",
        opts: { url: `${baseUrl}/api/movie`, connections: 50, duration: 10 },
      },
      {
        name: "GET /api/show?movieId=... (Uncached + full seats)",
        opts: {
          url: `${baseUrl}/api/show?movieId=${SAMPLE_MOVIE_ID}`,
          connections: 50,
          duration: 10,
        },
      },
      {
        name: "GET /api/booking/my (Auth)",
        opts: {
          url: `${baseUrl}/api/booking/my`,
          connections: 25,
          duration: 10,
          headers: { Authorization: `Bearer ${userToken}` },
        },
      },
      {
        name: "GET /api/admin/bookings (Admin unbounded)",
        opts: {
          url: `${baseUrl}/api/admin/bookings`,
          connections: 20,
          duration: 10,
          headers: { Authorization: `Bearer ${adminToken}` },
        },
      },
      {
        name: "GET /api/show/admin/summary (Route shadowing check)",
        opts: {
          url: `${baseUrl}/api/show/admin/summary`,
          connections: 10,
          duration: 5,
          headers: { Authorization: `Bearer ${adminToken}` },
        },
      },
      {
        name: "POST /api/booking/lock (Same seat contention)",
        opts: {
          url: `${baseUrl}/api/booking/lock`,
          method: "POST",
          connections: 20,
          duration: 5,
          headers: {
            Authorization: `Bearer ${userToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            scheduleId: SAMPLE_SCHEDULE_ID,
            category: "prime",
            seats: ["D15", "D16"],
          }),
        },
      },
    ];

    const apiResults = [];
    for (const b of benchmarks) {
      const runs = [];
      for (let run = 1; run <= RUNS_PER_TEST; run++) {
        const res = await runAutocannon(autocannon, b.opts);
        runs.push(summarizeAutocannon(b.name, res));
      }
      apiResults.push({
        endpoint: b.name,
        runs,
        median: {
          rpsAvg: median(runs.map((x) => x.rpsAvg)),
          latencyP50Ms: median(runs.map((x) => x.latencyP50Ms)),
          latencyP95Ms: median(runs.map((x) => x.latencyP95Ms)),
          latencyP97_5Ms: median(runs.map((x) => x.latencyP97_5Ms)),
          latencyP99Ms: median(runs.map((x) => x.latencyP99Ms)),
          errorRatePct: median(runs.map((x) => x.errorRatePct)),
        },
      });
    }

    const mongoQueries = await profileMongoQueries();

    const output = {
      timestamp: new Date().toISOString(),
      hardware: {
        cpuModel: os.cpus()[0]?.model?.trim(),
        logicalCores: os.cpus().length,
        totalMemoryGB: Number((os.totalmem() / 1024 ** 3).toFixed(2)),
        platform: `${os.platform()} ${os.release()} (${os.arch()})`,
        nodeVersion: process.version,
      },
      testSettings: {
        baseUrl,
        rateLimitBypassedForLoadTest: true,
        rateLimitMax: 1000000,
        seedCounts: {
          users: await mongoose.connection.db.collection("users").countDocuments(),
          movies: await Movie.countDocuments(),
          schedules: await Schedule.countDocuments(),
          bookings: await Booking.countDocuments(),
          payments: await Payment.countDocuments(),
        },
      },
      apiResults,
      mongoQueries,
    };

    console.log(JSON.stringify(output, null, 2));
  } finally {
    await new Promise((resolve) => server.close(resolve));
    const redis = getRedis();
    if (redis) await redis.quit();
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error("Benchmark failed:", err);
  process.exit(1);
});
