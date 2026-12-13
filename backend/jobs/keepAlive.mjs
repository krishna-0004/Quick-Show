import { logger } from "../utils/logger.mjs";

let intervalHandle = null;
let loggedFirstSuccess = false;

function isLocalhostUrl(urlStr) {
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.toLowerCase();
    return host === "localhost" || host === "127.0.0.1" || host === "::1";
  } catch {
    return true;
  }
}

export function getKeepAliveConfig() {
  const isProd = process.env.NODE_ENV === "production";
  const enabled = isProd && process.env.KEEP_ALIVE_ENABLED !== "false";
  const publicUrl = (
    process.env.PUBLIC_BACKEND_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  const intervalMs = Math.max(
    60_000,
    Number(process.env.KEEP_ALIVE_INTERVAL_MS || 5 * 60 * 1000)
  );
  const timeoutMs = Math.max(
    1_000,
    Number(process.env.KEEP_ALIVE_TIMEOUT_MS || 10_000)
  );
  return { enabled, publicUrl, intervalMs, timeoutMs };
}

export async function pingKeepAlive(fetchImpl = fetch) {
  const { publicUrl, timeoutMs } = getKeepAliveConfig();
  if (!publicUrl || isLocalhostUrl(publicUrl)) return { skipped: true };

  const target = `${publicUrl}/api/health`;
  try {
    const res = await fetchImpl(target, {
      method: "GET",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      logger.error("Keep-alive ping returned non-2xx status", {
        target,
        status: res.status,
      });
      return { ok: false, status: res.status };
    }
    if (!loggedFirstSuccess) {
      loggedFirstSuccess = true;
      logger.info("keep-alive first ping succeeded", {
        target,
        status: res.status,
      });
    }
    return { ok: true, status: res.status };
  } catch (err) {
    logger.error("Keep-alive ping failed", {
      target,
      error: err.message,
    });
    return { ok: false, error: err.message };
  }
}

export function startKeepAlive() {
  const { enabled, publicUrl, intervalMs } = getKeepAliveConfig();
  if (!enabled || !publicUrl || isLocalhostUrl(publicUrl)) {
    return null;
  }
  if (intervalHandle) return intervalHandle;

  loggedFirstSuccess = false;
  logger.info("keep-alive started", {
    target: `${publicUrl}/api/health`,
    intervalMs,
  });

  intervalHandle = setInterval(() => {
    void pingKeepAlive();
  }, intervalMs);

  if (typeof intervalHandle.unref === "function") {
    intervalHandle.unref();
  }
  return intervalHandle;
}

export function stopKeepAlive() {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
  loggedFirstSuccess = false;
}
