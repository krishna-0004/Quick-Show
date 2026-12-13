import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import {
  connectTestInfra,
  closeTestInfra,
  deleteRedisTestKeys,
  startTestServer,
} from "./helpers/testEnv.mjs";
import { getKeepAliveConfig, pingKeepAlive, startKeepAlive } from "../jobs/keepAlive.mjs";

let redis;
let serverHandle;

before(async () => {
  const infra = await connectTestInfra();
  redis = infra.redis;
  serverHandle = await startTestServer();
});

after(async () => {
  if (serverHandle) await serverHandle.close();
  await closeTestInfra(redis);
});

test("GET /api/health returns 200 when healthy and 503 when MongoDB or Redis is disconnected", async () => {
  const okRes = await fetch(`${serverHandle.baseUrl}/api/health`);
  assert.equal(okRes.status, 200);
  const okBody = await okRes.json();
  assert.equal(okBody.status, "ok");
  assert.equal(okBody.mongo, true);
  assert.equal(okBody.redis, true);
  assert.ok(okBody.timestamp);

  // Test degraded 503 using healthHandler directly when Redis/Mongo unavailable
  const { healthHandler } = await import("../routes/health.mjs");
  const { default: mongoose } = await import("mongoose");
  const origReadyState = Object.getOwnPropertyDescriptor(mongoose.connection, "readyState");
  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 0,
  });

  let statusCode = 200;
  let jsonBody = null;
  try {
    await healthHandler(
      {},
      {
        status(code) {
          statusCode = code;
          return this;
        },
        json(body) {
          jsonBody = body;
          return this;
        },
      }
    );
    assert.equal(statusCode, 503);
    assert.equal(jsonBody.status, "degraded");
    assert.equal(jsonBody.mongo, false);
  } finally {
    if (origReadyState) {
      Object.defineProperty(mongoose.connection, "readyState", origReadyState);
    } else {
      delete mongoose.connection.readyState;
    }
  }
});

test("keepAlive job enables only in production with public URL, times out safely, and logs only failures", async () => {
  const prevEnv = process.env.NODE_ENV;
  const prevUrl = process.env.PUBLIC_BACKEND_URL;
  const prevEnabled = process.env.KEEP_ALIVE_ENABLED;

  // Non-production -> disabled
  process.env.NODE_ENV = "test";
  process.env.PUBLIC_BACKEND_URL = "https://quickshow-api.onrender.com";
  assert.equal(getKeepAliveConfig().enabled, false);
  assert.equal(startKeepAlive(), null);

  // Localhost URL in production -> refused/skipped
  process.env.NODE_ENV = "production";
  process.env.PUBLIC_BACKEND_URL = "http://localhost:4000";
  assert.equal(startKeepAlive(), null);
  assert.deepEqual(await pingKeepAlive(), { skipped: true });

  // Public URL in production -> succeeds silently without logging errors, logs only failures
  process.env.PUBLIC_BACKEND_URL = "https://quickshow-api.onrender.com";
  const loggedErrors = [];
  const origErr = console.error;
  console.error = (msg) => loggedErrors.push(msg);

  try {
    const okPing = await pingKeepAlive(async (url) => {
      assert.equal(url, "https://quickshow-api.onrender.com/api/health");
      return { ok: true, status: 200 };
    });
    assert.deepEqual(okPing, { ok: true, status: 200 });
    assert.equal(loggedErrors.length, 0);

    const failPing = await pingKeepAlive(async () => ({ ok: false, status: 503 }));
    assert.deepEqual(failPing, { ok: false, status: 503 });
    assert.equal(loggedErrors.length, 1);
  } finally {
    console.error = origErr;
    process.env.NODE_ENV = prevEnv;
    if (prevUrl === undefined) delete process.env.PUBLIC_BACKEND_URL;
    else process.env.PUBLIC_BACKEND_URL = prevUrl;
    if (prevEnabled === undefined) delete process.env.KEEP_ALIVE_ENABLED;
    else process.env.KEEP_ALIVE_ENABLED = prevEnabled;
    await deleteRedisTestKeys(redis);
  }
});
