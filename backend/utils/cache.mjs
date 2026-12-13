import { getRedis } from "../config/redis.mjs";

function getPrefix() {
  return process.env.REDIS_KEY_PREFIX || "";
}

export function cacheKey(rawKey) {
  return `${getPrefix()}${rawKey}`;
}

export function stableQueryString(queryObj = {}) {
  const keys = Object.keys(queryObj).sort();
  const normalized = {};
  for (const k of keys) {
    if (queryObj[k] !== undefined && queryObj[k] !== "") {
      normalized[k] = queryObj[k];
    }
  }
  return JSON.stringify(normalized);
}

export async function getCacheVersion(namespace) {
  try {
    const redis = getRedis();
    const ver = await redis.get(cacheKey(`cache:ver:${namespace}`));
    return ver || "1";
  } catch {
    return "1";
  }
}

export async function bumpCacheVersion(namespace) {
  try {
    const redis = getRedis();
    await redis.incr(cacheKey(`cache:ver:${namespace}`));
  } catch {
    // Non-fatal cache invalidation failure
  }
}

export async function getCachedJson(rawKey) {
  try {
    const redis = getRedis();
    const val = await redis.get(cacheKey(rawKey));
    return val ? JSON.parse(val) : null;
  } catch {
    return null;
  }
}

export async function setCachedJson(rawKey, value, ttlSeconds = 300) {
  try {
    const redis = getRedis();
    await redis.set(cacheKey(rawKey), JSON.stringify(value), "EX", ttlSeconds);
  } catch {
    // Non-fatal cache write failure
  }
}

export async function deleteCacheKey(rawKey) {
  try {
    const redis = getRedis();
    await redis.del(cacheKey(rawKey));
  } catch {
    // Non-fatal cache delete failure
  }
}
