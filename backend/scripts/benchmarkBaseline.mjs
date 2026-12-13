import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import http from "http";
import os from "os";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../.env"), quiet: true });

const PORT = Number(process.env.BENCH_PORT || 4050);
const DB_NAME = process.env.TEST_DB_NAME || "quickshow_test";

function assertTestDatabaseName(name) {
  if (!name || !name.endsWith("_test")) {
    throw new Error(
      `Refusing to benchmark: target database "${name}" must end with "_test".`
    );
  }
}

assertTestDatabaseName(DB_NAME);
if (!process.env.MONGO_URL) throw new Error("MONGO_URL is not configured.");
if (!process.env.REDIS_URL) throw new Error("REDIS_URL is not configured.");

// Override DB and rate-limit settings in-process BEFORE importing app.mjs
process.env.PORT = String(PORT);
process.env.NODE_ENV = "production";
process.env.DB_NAME = DB_NAME;
process.env.JWT_ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET || "local_baseline_access_secret";
process.env.JWT_REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET || "local_baseline_refresh_secret";
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || "rzp_test_baseline";
process.env.RAZORPAY_KEY_SECRET =
  process.env.RAZORPAY_KEY_SECRET || "rzp_test_secret_baseline";
process.env.RAZORPAY_WEBHOOK_SECRET =
  process.env.RAZORPAY_WEBHOOK_SECRET || "rzp_webhook_baseline";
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

function median(values) {
  const nums = values
    .filter((v) => typeof v === "number" && Number.isFinite(v))
    .sort((a, b) => a - b);
  if (nums.length === 0) return null;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 === 1
    ? nums[mid]
    : Number(((nums[mid - 1] + nums[mid]) / 2).toFixed(2));
}

function makeToken(userId, email, role) {
  return jwt.sign(
    { id: userId, email, role, tv: 0 },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: "30m" }
  );
}

async function runAutocannon(autocannon, opts) {
  const responseTimes = [];
  const result = await new Promise((resolve, reject) => {
    const instance = autocannon(opts, (err, res) => {
      if (err) return reject(err);
      resolve(res);
    });
    instance.on("response", (_client, _statusCode, _resBytes, responseTime) => {
      if (typeof responseTime === "number" && Number.isFinite(responseTime)) {
        responseTimes.push(responseTime);
      }
    });
    autocannon.track(instance, { renderProgressBar: false });
  });
  responseTimes.sort((a, b) => a - b);
  const p95Exact =
    responseTimes.length > 0
      ? Number(responseTimes[Math.ceil(0.95 * responseTimes.length) - 1].toFixed(2))
      : null;
  return { ...result, exactP95Ms: p95Exact };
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
    latencyP95Ms: r.exactP95Ms ?? null,
    latencyP97_5Ms: r.latency?.p97_5 ?? null,
    latencyP99Ms: r.latency?.p99 ?? 0,
    status2xx: r["2xx"] || 0,
    status4xx: r["4xx"] || 0,
    status5xx: r["5xx"] || 0,
    non2xx,
    errors: r.errors || 0,
    timeouts: r.timeouts || 0,
    errorRatePct: errorRate,
  };
}

async function deleteTestKeys(redis) {
  let cursor = "0";
  let deleted = 0;
  do {
    const [nextCursor, keys] = await redis.scan(
      cursor,
      "MATCH",
      "test:*",
      "COUNT",
      100
    );
    cursor = nextCursor;
    if (keys.length > 0) {
      await redis.del(...keys);
      deleted += keys.length;
    }
  } while (cursor !== "0");
  return deleted;
}

async function main() {
  let autocannon;
  try {
    ({ default: autocannon } = await import("autocannon"));
  } catch {
    console.error("autocannon is not installed. Run: npm install -D autocannon");
    process.exit(1);
  }

  const { ConnectDB } = await import("../config/db.mjs");
  const { ConnectRedis, getRedis } = await import("../config/redis.mjs");
  const { Booking } = await import("../models/Booking.mjs");
  const { Payment } = await import("../models/Payment.mjs");
  const { Schedule } = await import("../models/Schedule.mjs");
  const { Movie } = await import("../models/Movie.mjs");

  await ConnectDB();
  const connectedDbName = mongoose.connection.db.databaseName;
  assertTestDatabaseName(connectedDbName);

  await ConnectRedis();
  const redis = getRedis();
  const pong = await redis.ping();
  if (pong !== "PONG") throw new Error(`Unexpected Redis PING: ${pong}`);

  const { default: app } = await import("../app.mjs");

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(PORT, "127.0.0.1", resolve));

  const userToken = makeToken(REGULAR_USER_ID, "user1@quickshow.local", "user");
  const adminToken = makeToken(ADMIN_USER_ID, "admin@quickshow.local", "admin");
  const baseUrl = `http://127.0.0.1:${PORT}`;
  const RUNS_PER_TEST = 3;

  try {
    // Warm movie endpoint once using isolated query param so shared Redis 'movies:{}' is untouched
    await fetch(`${baseUrl}/api/movie?_bench=test`);

    // Light free-tier-friendly concurrency & duration
    const benchmarks = [
      {
        name: "GET /api/health",
        opts: { url: `${baseUrl}/api/health`, connections: 5, duration: 5 },
      },
      {
        name: "GET /api/movie (Redis cached)",
        opts: { url: `${baseUrl}/api/movie?_bench=test`, connections: 8, duration: 5 },
      },
      {
        name: "GET /api/show?movieId=... (Uncached + full seats)",
        opts: {
          url: `${baseUrl}/api/show?movieId=${SAMPLE_MOVIE_ID}`,
          connections: 8,
          duration: 5,
        },
      },
      {
        name: "GET /api/booking/my (Auth)",
        opts: {
          url: `${baseUrl}/api/booking/my`,
          connections: 5,
          duration: 5,
          headers: { Authorization: `Bearer ${userToken}` },
        },
      },
      {
        name: "GET /api/admin/bookings (Admin unbounded)",
        opts: {
          url: `${baseUrl}/api/admin/bookings`,
          connections: 5,
          duration: 5,
          headers: { Authorization: `Bearer ${adminToken}` },
        },
      },
      {
        name: "GET /api/show/admin/summary (Route shadowing check)",
        opts: {
          url: `${baseUrl}/api/show/admin/summary`,
          connections: 5,
          duration: 3,
          headers: { Authorization: `Bearer ${adminToken}` },
        },
      },
      {
        name: "POST /api/booking/lock (Same seat contention)",
        opts: {
          url: `${baseUrl}/api/booking/lock`,
          method: "POST",
          connections: 5,
          duration: 3,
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
        if (b.name.startsWith("POST /api/booking/lock")) {
          await redis.del(`lock:schedule:${SAMPLE_SCHEDULE_ID}`);
          await Booking.deleteMany({
            scheduleId: SAMPLE_SCHEDULE_ID,
            seats: ["D15", "D16"],
          });
        }
        const res = await runAutocannon(autocannon, b.opts);
        runs.push(summarizeAutocannon(b.name, res));
      }
      apiResults.push({
        endpoint: b.name,
        connections: b.opts.connections,
        durationSec: b.opts.duration,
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

    // Slow MongoDB query analysis (explain executionStats + N+1)
    const mongoQueries = [];
    const explainCursor = async (name, cursor) => {
      const start = performance.now();
      const exp = await cursor.explain("executionStats");
      const elapsedMs = Number((performance.now() - start).toFixed(2));
      const stats = exp.executionStats || {};
      const stage =
        exp.queryPlanner?.winningPlan?.inputStage?.stage ||
        exp.queryPlanner?.winningPlan?.stage ||
        "UNKNOWN";
      mongoQueries.push({
        name,
        stage,
        executionTimeMs: stats.executionTimeMillis ?? elapsedMs,
        roundtripMs: elapsedMs,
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

    const n1Start = performance.now();
    const allSchedules = await Schedule.find().populate("movieId", "title").lean();
    await Promise.all(
      allSchedules.map((s) =>
        Booking.find({ scheduleId: s._id, bookingStatus: "confirmed" }).lean()
      )
    );
    const n1ElapsedMs = Number((performance.now() - n1Start).toFixed(2));
    mongoQueries.push({
      name: `getScheduleSummary N+1 pattern (1 + ${allSchedules.length} queries)`,
      stage: "N+1_APP_LOOP",
      executionTimeMs: n1ElapsedMs,
      roundtripMs: n1ElapsedMs,
      totalDocsExamined: null,
      totalKeysExamined: null,
      nReturned: allSchedules.length,
    });

    // Clean only test:* keys and the exact isolated keys created by this benchmark
    await deleteTestKeys(redis);
    await redis.del(
      'movies:{"_bench":"test"}',
      `lock:schedule:${SAMPLE_SCHEDULE_ID}`
    );
    await Booking.deleteMany({
      scheduleId: SAMPLE_SCHEDULE_ID,
      seats: ["D15", "D16"],
    });

    const output = {
      timestamp: new Date().toISOString(),
      dbName: connectedDbName,
      hardware: {
        cpuModel: os.cpus()[0]?.model?.trim(),
        logicalCores: os.cpus().length,
        totalMemoryGB: Number((os.totalmem() / 1024 ** 3).toFixed(2)),
        platform: `${os.platform()} ${os.release()} (${os.arch()})`,
        nodeVersion: process.version,
      },
      testSettings: {
        baseUrl,
        cloudTargets: "MongoDB Atlas + Redis Cloud (results include cloud network latency)",
        runsPerEndpoint: RUNS_PER_TEST,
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
    await redis.quit();
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error("Benchmark failed:", err.message || err);
  process.exit(1);
});
