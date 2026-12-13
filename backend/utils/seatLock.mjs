// utils/seatLock.mjs
import { ConnectRedis } from "../config/redis.mjs";

const redis = ConnectRedis();

const defaultTTL = parseInt(process.env.BOOKING_LOCK_TTL_SECONDS || "300", 10);

function getPrefix() {
  return process.env.REDIS_KEY_PREFIX || "";
}

export function getSeatLockKey(scheduleId, category, seat) {
  return `${getPrefix()}lock:schedule:${scheduleId}:${category}:${seat}`;
}

const LOCK_SEATS_LUA = `
  local ttl = tonumber(ARGV[1])
  local owner = ARGV[2]
  for i = 1, #KEYS do
    if redis.call("EXISTS", KEYS[i]) == 1 then
      return { err = KEYS[i] }
    end
  end
  for i = 1, #KEYS do
    redis.call("SET", KEYS[i], owner, "EX", ttl)
  end
  return "OK"
`;

const UNLOCK_OWNED_SEATS_LUA = `
  local owner = ARGV[1]
  local deleted = 0
  for i = 1, #KEYS do
    if redis.call("GET", KEYS[i]) == owner then
      deleted = deleted + redis.call("DEL", KEYS[i])
    end
  end
  return deleted
`;

export async function lockSeats(
  scheduleId,
  seats = [],
  category,
  ownerId,
  ttl = defaultTTL
) {
  if (!seats || seats.length === 0) {
    return { success: false, message: "No seats requested" };
  }
  if (!category) {
    return { success: false, message: "Category is required" };
  }

  const keys = seats.map((s) => getSeatLockKey(scheduleId, category, s));

  try {
    await redis.eval(LOCK_SEATS_LUA, keys.length, ...keys, ttl.toString(), ownerId);
    return { success: true, lockedSeats: seats };
  } catch (err) {
    const conflict = err.message || err.toString();
    return { success: false, message: `Seat already locked: ${conflict}` };
  }
}

export async function checkLockedSeats(scheduleId, seats = [], category) {
  if (!seats || seats.length === 0 || !category) return [];
  const keys = seats.map((s) => getSeatLockKey(scheduleId, category, s));
  const res = await redis.mget(...keys);
  const conflicts = [];
  for (let i = 0; i < seats.length; i++) {
    if (res[i]) conflicts.push({ seat: seats[i], owner: res[i] });
  }
  return conflicts;
}

export async function unlockSeats(
  scheduleId,
  seats = [],
  category,
  expectedOwnerId = null
) {
  if (!seats || seats.length === 0 || !category) return 0;
  const keys = seats.map((s) => getSeatLockKey(scheduleId, category, s));
  if (expectedOwnerId) {
    return await redis.eval(
      UNLOCK_OWNED_SEATS_LUA,
      keys.length,
      ...keys,
      expectedOwnerId
    );
  }
  return await redis.del(...keys);
}

export async function getLocks(scheduleId) {
  const base = `${getPrefix()}lock:schedule:${scheduleId}:`;
  const locks = {};
  let cursor = "0";
  do {
    const [nextCursor, keys] = await redis.scan(
      cursor,
      "MATCH",
      `${base}*`,
      "COUNT",
      100
    );
    cursor = nextCursor;
    if (keys.length > 0) {
      const values = await redis.mget(...keys);
      keys.forEach((fullKey, idx) => {
        if (values[idx]) {
          locks[fullKey.slice(base.length)] = values[idx];
        }
      });
    }
  } while (cursor !== "0");
  return locks;
}
