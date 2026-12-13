// routes/authRoutes.mjs

import express from "express";
import cookieParser from "cookie-parser";
import passport from "passport";
import { createLimiter, parseRateLimitNumber } from "../middlewares/rateLimit.mjs"; 
import { requireAuth } from "../middlewares/auth.mjs";
import {
  oauthSuccess,
  me,
  refresh,
  logout,
  logoutAll,
} from "../controllers/authController.mjs";

const router = express.Router();

function getAllowedCsrfOrigins() {
  const list = [
    process.env.FRONTEND_URL,
    process.env.BACKEND_URL,
    ...(process.env.ALLOWED_ORIGINS || "").split(","),
  ]
    .map((o) => (o || "").trim().replace(/\/+$/, ""))
    .filter(Boolean);

  if (process.env.NODE_ENV !== "production") {
    list.push("http://localhost:5173", "http://127.0.0.1:5173", "http://127.0.0.1:4173");
  }
  return new Set(list);
}

function verifyCsrf(req, res, next) {
  const csrfHeader = req.headers["x-requested-with"];
  if (!csrfHeader) {
    return res.status(403).json({ message: "CSRF protection: missing X-Requested-With header" });
  }

  const allowedOrigins = getAllowedCsrfOrigins();
  const originHeader = req.headers.origin;
  const refererHeader = req.headers.referer;

  if (originHeader) {
    const normalized = originHeader.replace(/\/+$/, "");
    if (!allowedOrigins.has(normalized)) {
      return res.status(403).json({ message: "CSRF protection: origin not allowed" });
    }
  } else if (refererHeader) {
    try {
      const refOrigin = new URL(refererHeader).origin;
      if (!allowedOrigins.has(refOrigin)) {
        return res.status(403).json({ message: "CSRF protection: referer not allowed" });
      }
    } catch {
      return res.status(403).json({ message: "CSRF protection: invalid referer" });
    }
  }

  next();
}

// =======================
// Middlewares
// =======================

// Parse cookies (needed for refresh token handling)
router.use(cookieParser());

// ✅ Create rate limiter instances ONCE at startup (per route-type)
const oauthLimiter = createLimiter({
  max: parseRateLimitNumber("RATE_LIMIT_OAUTH_MAX", 20), // max 20 requests per minute
  windowMs: parseRateLimitNumber("RATE_LIMIT_WINDOW_MS", 60 * 1000), // 1 minute window
  prefix: "rl:oauth:",    // Redis prefix for oauth-related routes
});

const refreshLimiter = createLimiter({
  max: parseRateLimitNumber("RATE_LIMIT_REFRESH_MAX", 30), // max 30 refresh calls per minute
  windowMs: parseRateLimitNumber("RATE_LIMIT_WINDOW_MS", 60 * 1000), // 1 minute window
  prefix: "rl:refresh:",  // Redis prefix for refresh route
});

// =======================
// Routes
// =======================

/**
 * Google OAuth entrypoint
 * - Uses Passport Google strategy
 * - Scope requests profile + email
 * - Stateless: no sessions (JWT based auth only)
 */
router.get(
  "/google",
  oauthLimiter,
  passport.authenticate("google", {
    scope: ["profile", "email"],
    session: false,
  })
);

/**
 * Google OAuth callback
 * - Handles provider callback
 * - Redirects to frontend (success or failure)
 * - Stateless: no sessions (JWT based auth only)
 */
router.get(
  "/google/callback",
  oauthLimiter,
  passport.authenticate("google", {
    failureRedirect: `${process.env.FRONTEND_URL}/login?error=oauth`,
    session: false,
  }),
  oauthSuccess
);

/**
 * Get current logged-in user
 * - Requires valid access token
 */
router.get("/me", requireAuth, me);

/**
 * Refresh token rotation + reuse detection
 * - Rate limited and CSRF-protected
 */
router.post("/refresh", refreshLimiter, verifyCsrf, refresh);

/**
 * Logout current device/session
 */
router.post("/logout", verifyCsrf, logout);

/**
 * Logout from all devices/sessions
 */
router.post("/logout-all", requireAuth, logoutAll);

export default router;
