import express from "express";
import { checkMongoHealth } from "../config/db.mjs";
import { checkRedisHealth } from "../config/redis.mjs";

const router = express.Router();

export async function healthHandler(req, res) {
  const [mongo, redis] = await Promise.all([
    checkMongoHealth(),
    checkRedisHealth(),
  ]);

  const healthy = Boolean(mongo && redis);
  res.status(healthy ? 200 : 503).json({
    status: healthy ? "ok" : "degraded",
    mongo,
    redis,
    message: healthy ? "Server is running properly" : "One or more dependencies are unavailable",
    timestamp: new Date().toISOString(),
  });
}

router.get("/", healthHandler);

export default router;
