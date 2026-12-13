import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  connectTestInfra,
  closeTestInfra,
  deleteRedisTestKeys,
  startTestServer,
} from "./helpers/testEnv.mjs";
import { User } from "../models/user-model.mjs";
import { oauthSuccess } from "../controllers/authController.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), deleteRedisTestKeys(redis)]);
});

function createMockRes() {
  return {
    statusCode: 200,
    cookies: {},
    redirectUrl: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    cookie(name, val, opts) {
      this.cookies[name] = { val, opts };
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    redirect(url) {
      this.redirectUrl = url;
      return this;
    },
  };
}

test("oauthSuccess does not expose accessToken in redirect URL, sets httpOnly cookie, and uses ADMIN_EMAILS env", async () => {
  process.env.ADMIN_EMAILS = "ops-admin@quickshow.test";

  const oldHardcodedUser = await User.create({
    googleId: "g-old-hardcoded",
    name: "Old Hardcoded",
    email: "krishnakadukar004@gmail.com",
    role: "user",
  });

  const envAdminUser = await User.create({
    googleId: "g-env-admin",
    name: "Env Admin",
    email: "ops-admin@quickshow.test",
    role: "user",
  });

  const req1 = { user: oldHardcodedUser, headers: {}, ip: "127.0.0.1" };
  const res1 = createMockRes();
  await oauthSuccess(req1, res1);

  assert.ok(res1.redirectUrl, "Expected redirect URL");
  assert.equal(
    res1.redirectUrl.includes("accessToken"),
    false,
    `Redirect URL must not contain accessToken, got: ${res1.redirectUrl}`
  );
  assert.ok(res1.cookies.refreshToken?.val, "Expected httpOnly refreshToken cookie");
  assert.equal(res1.cookies.refreshToken.opts.httpOnly, true);
  assert.notEqual(
    res1.cookies.refreshToken.opts.sameSite?.toLowerCase(),
    "none",
    "Non-production localhost cookie should not require SameSite=None without Secure"
  );

  const reloadedOld = await User.findById(oldHardcodedUser._id);
  assert.equal(
    reloadedOld.role,
    "user",
    "Hardcoded personal email must not be granted admin unless listed in ADMIN_EMAILS"
  );

  const req2 = { user: envAdminUser, headers: {}, ip: "127.0.0.1" };
  const res2 = createMockRes();
  await oauthSuccess(req2, res2);

  const reloadedEnvAdmin = await User.findById(envAdminUser._id);
  assert.equal(reloadedEnvAdmin.role, "admin");
});

test("POST /api/auth/refresh enforces CSRF Origin/header protection and rotates refresh cookie", async () => {
  const user = await User.create({
    googleId: "g-refresh-user",
    name: "Refresh User",
    email: "refresh@quickshow.test",
    role: "user",
  });

  const req = { user, headers: {}, ip: "127.0.0.1" };
  const res = createMockRes();
  await oauthSuccess(req, res);
  const refreshCookie = res.cookies.refreshToken?.val;
  assert.ok(refreshCookie);

  // Disallowed Origin should be rejected with 403
  const badOriginRes = await fetch(`${serverHandle.baseUrl}/api/auth/refresh`, {
    method: "POST",
    headers: {
      Cookie: `refreshToken=${refreshCookie}`,
      Origin: "https://evil-attacker.example",
      "X-Requested-With": "QuickShow",
    },
  });
  assert.equal(badOriginRes.status, 403);

  // Missing custom CSRF header on cookie endpoint should be rejected with 403
  const missingCsrfHeaderRes = await fetch(
    `${serverHandle.baseUrl}/api/auth/refresh`,
    {
      method: "POST",
      headers: {
        Cookie: `refreshToken=${refreshCookie}`,
        Origin: "http://localhost:5173",
      },
    }
  );
  assert.equal(missingCsrfHeaderRes.status, 403);

  // Valid request succeeds and rotates token
  const validRes = await fetch(`${serverHandle.baseUrl}/api/auth/refresh`, {
    method: "POST",
    headers: {
      Cookie: `refreshToken=${refreshCookie}`,
      Origin: "http://localhost:5173",
      "X-Requested-With": "QuickShow",
    },
  });
  assert.equal(validRes.status, 200);
  const data = await validRes.json();
  assert.ok(data.accessToken);
});

test("frontend AuthContext and axios store tokens in memory only, remove URL hash tokens, and fix double refresh & retry loop", async () => {
  const axiosPath = path.resolve(__dirname, "../..", "frontend/src/utils/axios.js");
  const authCtxPath = path.resolve(
    __dirname,
    "../..",
    "frontend/src/context/AuthContext.jsx"
  );

  const axiosSrc = fs.readFileSync(axiosPath, "utf8");
  const authCtxSrc = fs.readFileSync(authCtxPath, "utf8");

  assert.equal(
    axiosSrc.includes("localStorage"),
    false,
    "axios.js must not store or read accessToken in localStorage"
  );
  assert.equal(
    authCtxSrc.includes("accessToken="),
    false,
    "AuthContext.jsx must not parse accessToken from URL hash"
  );

  const useEffectCount = (authCtxSrc.match(/\buseEffect\s*\(/g) || []).length;
  const authCtxRefreshCalls = (
    authCtxSrc.match(/(\/auth\/refresh|refreshAccessToken\s*\()/g) || []
  ).length;
  assert.equal(useEffectCount, 1, `AuthContext.jsx must have 1 useEffect, found ${useEffectCount}`);
  assert.equal(
    authCtxRefreshCalls,
    1,
    `AuthContext.jsx should only trigger refresh once on mount (found ${authCtxRefreshCalls} calls)`
  );

  assert.match(
    axiosSrc,
    /isAuthRefreshOrLogout|originalRequest\??\.url\??\.includes\(['"]\/auth\/refresh['"]\)/,
    "axios.js interceptor must check request URL before retrying 401"
  );

  // Runtime check of axios.js single-flight refresh & no-loop behavior on 401
  const { pathToFileURL } = await import("url");
  const http = await import("http");
  const { api, refreshAccessToken, store } = await import(
    pathToFileURL(axiosPath).href
  );

  let refreshCallCount = 0;
  let shouldRejectRefresh = true;
  const mockServer = http.createServer((req, res) => {
    if (req.url === "/api/auth/refresh") {
      refreshCallCount += 1;
      if (shouldRejectRefresh) {
        res.writeHead(401, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ message: "No Refresh Token" }));
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ accessToken: "in-memory-token-1" }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((r) => mockServer.listen(0, "127.0.0.1", r));
  const { port } = mockServer.address();
  const prevBase = api.defaults.baseURL;
  api.defaults.baseURL = `http://127.0.0.1:${port}/api`;

  try {
    // 1. Failing /auth/refresh must NOT trigger an interceptor retry loop
    await assert.rejects(() => api.post("/auth/refresh"));
    assert.equal(refreshCallCount, 1, "401 on /auth/refresh must not retry in a loop");

    // 2. Concurrent refreshAccessToken calls share one HTTP /auth/refresh request
    shouldRejectRefresh = false;
    refreshCallCount = 0;
    const [t1, t2] = await Promise.all([refreshAccessToken(), refreshAccessToken()]);
    assert.equal(t1, "in-memory-token-1");
    assert.equal(t2, "in-memory-token-1");
    assert.equal(refreshCallCount, 1, "Concurrent refresh calls must coalesce to 1 request");
    assert.equal(store.getAccessToken(), "in-memory-token-1");
    store.clear();
  } finally {
    api.defaults.baseURL = prevBase;
    await new Promise((r) => mockServer.close(r));
  }
});
