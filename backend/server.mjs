// server.mjs
import dotenv from "dotenv";
dotenv.config({ quiet: true });

import http from "http";
import { ConnectDB } from "./config/db.mjs";
import { ConnectRedis, getRedis } from "./config/redis.mjs";
import { startKeepAlive, stopKeepAlive } from "./jobs/keepAlive.mjs";
import { logger } from "./utils/logger.mjs";

const PORT = process.env.PORT || 4000;
let server;

async function start() {
  try {
    await ConnectDB();
    await ConnectRedis();

    // Import app *after* Redis is connected
    const { default: app } = await import("./app.mjs");

    server = http.createServer(app);

    server.listen(PORT, () => {
      logger.info("Server started", {
        url: process.env.BACKEND_URL || `http://localhost:${PORT}`,
      });
      startKeepAlive();
    });
  } catch (err) {
    logger.error("Failed to start server", { error: err.message });
    process.exit(1);
  }
}

async function shutdown(signal) {
  logger.info("Shutdown signal received", { signal });
  stopKeepAlive();

  server?.close(async () => {
    try {
      const redis = getRedis();
      if (redis) {
        await redis.quit();
      }
    } catch (err) {
      logger.error("Error during shutdown", { error: err.message });
    } finally {
      process.exit(0);
    }
  });
}

["SIGINT", "SIGTERM"].forEach((signal) => {
  process.on(signal, () => shutdown(signal));
});

start();
