import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import http from "http";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, "../../.env"), quiet: true });

export const TEST_DB_NAME = "quickshow_test";
export const REDIS_TEST_PREFIX = "test:";

if (!TEST_DB_NAME.endsWith("_test")) {
  throw new Error(`Unsafe test database name: ${TEST_DB_NAME}`);
}

process.env.NODE_ENV = "test";
process.env.DB_NAME = TEST_DB_NAME;
process.env.REDIS_KEY_PREFIX = REDIS_TEST_PREFIX;
process.env.FRONTEND_URL = "http://localhost:5173";
process.env.JWT_ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET || "quickshow_test_access_secret_32chars_min";
process.env.JWT_REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET || "quickshow_test_refresh_secret_32chars_min";
process.env.RAZORPAY_KEY_ID = "rzp_test_quickshow_local";
process.env.RAZORPAY_KEY_SECRET = "rzp_test_secret_for_unit_tests";
process.env.RAZORPAY_WEBHOOK_SECRET = "rzp_webhook_secret_for_unit_tests";
process.env.ADMIN_EMAILS = "admin@quickshow.local";

// Raise rate limits only inside test runner so rapid test assertions don't hit 429
process.env.RATE_LIMIT_WINDOW_MS = "60000";
process.env.RATE_LIMIT_GLOBAL_MAX = "100000";
process.env.RATE_LIMIT_AUTH_MAX = "100000";
process.env.RATE_LIMIT_MOVIE_MAX = "100000";
process.env.RATE_LIMIT_SCHEDULE_MAX = "100000";
process.env.RATE_LIMIT_OAUTH_MAX = "100000";
process.env.RATE_LIMIT_REFRESH_MAX = "100000";

export async function connectTestInfra() {
  const { ConnectDB } = await import("../../config/db.mjs");
  const { ConnectRedis, getRedis } = await import("../../config/redis.mjs");

  await ConnectDB();
  const actualDb = mongoose.connection.db.databaseName;
  if (!actualDb.endsWith("_test")) {
    throw new Error(`Refusing to run tests against non-test DB: "${actualDb}"`);
  }

  await ConnectRedis();
  const redis = getRedis();
  await redis.ping();
  return { mongoose, redis };
}

export async function deleteRedisTestKeys(redis) {
  let cursor = "0";
  let deleted = 0;
  do {
    const [nextCursor, keys] = await redis.scan(
      cursor,
      "MATCH",
      `${REDIS_TEST_PREFIX}*`,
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

export async function startTestServer() {
  const { default: app } = await import("../../app.mjs");
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  return {
    server,
    baseUrl,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

export function signTestAccessToken(user) {
  return jwt.sign(
    {
      id: user._id.toString(),
      email: user.email,
      role: user.role,
      tv: user.tokenVersion ?? 0,
    },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: "15m" }
  );
}

export async function closeTestInfra(redis) {
  await deleteRedisTestKeys(redis);
  if (redis) await redis.quit();
  await mongoose.disconnect();
}
