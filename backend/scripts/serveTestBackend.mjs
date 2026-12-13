import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import http from "http";
import mongoose from "mongoose";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../.env"), quiet: true });

const PORT = Number(process.env.TEST_BACKEND_PORT || 4055);
const DB_NAME = process.env.TEST_DB_NAME || "quickshow_test";

if (!DB_NAME.endsWith("_test")) {
  throw new Error(`Refusing to start test backend: "${DB_NAME}" must end with "_test".`);
}

process.env.PORT = String(PORT);
process.env.NODE_ENV = "production";
process.env.DB_NAME = DB_NAME;
process.env.FRONTEND_URL = process.env.FRONTEND_URL || "http://127.0.0.1:4173";
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || "local_baseline_access_secret";
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || "local_baseline_refresh_secret";
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || "rzp_test_baseline";
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || "rzp_test_secret_baseline";
process.env.RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || "rzp_webhook_baseline";

const { ConnectDB } = await import("../config/db.mjs");
const { ConnectRedis, getRedis } = await import("../config/redis.mjs");

await ConnectDB();
if (!mongoose.connection.db.databaseName.endsWith("_test")) {
  throw new Error("Refusing to serve non-test database.");
}
await ConnectRedis();
const { default: app } = await import("../app.mjs");

const server = http.createServer(app);
server.listen(PORT, "127.0.0.1", () => {
  console.log(`Test backend listening on http://127.0.0.1:${PORT} (DB: ${mongoose.connection.db.databaseName})`);
});

async function shutdown() {
  server.close(async () => {
    try {
      const redis = getRedis();
      if (redis) await redis.quit();
      await mongoose.disconnect();
    } finally {
      process.exit(0);
    }
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
