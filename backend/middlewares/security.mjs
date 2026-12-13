// middlewares/security.mjs

import helmet from "helmet";
import cors from "cors";
import compression from "compression";
import mongoSanitize from "express-mongo-sanitize";
import xss from "xss";
import hpp from "hpp";
import morgan from "morgan";

const xssFilter = new xss.FilterXSS();

export function getAllowedOrigins() {
  const configured = [
    process.env.FRONTEND_URL,
    ...(process.env.ALLOWED_ORIGINS || "").split(","),
  ]
    .map((origin) => (origin || "").trim().replace(/\/+$/, ""))
    .filter(Boolean);

  if (process.env.NODE_ENV !== "production") {
    configured.push(
      "http://localhost:5173",
      "http://127.0.0.1:5173",
      "http://localhost:4173",
      "http://127.0.0.1:4173"
    );
  }

  return new Set(configured);
}

/**
 * applySecurity
 * - Applies HTTP headers, CORS, compression, and logging before body parsing
 */
export const applySecurity = (app) => {
  app.use(
    helmet({
      crossOriginEmbedderPolicy: false,
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          "img-src": ["'self'", "data:", "https:"],
          "frame-src": [
            "'self'",
            "https://www.youtube.com",
            "https://player.vimeo.com",
          ],
          "media-src": ["'self'", "https:"],
        },
      },
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        const normalized = origin.trim().replace(/\/+$/, "");
        const allowed = getAllowedOrigins();
        if (allowed.has(normalized)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
    })
  );

  app.use(compression());

  if (process.env.NODE_ENV !== "production") app.use(morgan("dev"));
};

/**
 * applyInputSanitizers
 * - Must be mounted AFTER express.json() so req.body is populated
 */
export const applyInputSanitizers = (app) => {
  app.use((req, _res, next) => {
    // Preserve raw Buffer bodies (e.g. Razorpay webhook signature verification)
    if (req.body && !Buffer.isBuffer(req.body)) {
      mongoSanitize.sanitize(req.body);
      req.body = deepXssSanitize(req.body, xssFilter);
    }

    if (req.params) {
      mongoSanitize.sanitize(req.params);
      const cleanParams = deepXssSanitize(req.params, xssFilter);
      Object.assign(req.params, cleanParams);
    }

    if (req.query && typeof req.query === "object") {
      mongoSanitize.sanitize(req.query);
      for (const key of Object.keys(req.query)) {
        req.query[key] = deepXssSanitize(req.query[key], xssFilter);
      }
    }

    next();
  });

  app.use(hpp());
};

function deepXssSanitize(obj, filter) {
  if (typeof obj === "string") return filter.process(obj);
  if (Array.isArray(obj))
    return obj.map((item) => deepXssSanitize(item, filter));
  if (obj && typeof obj === "object") {
    const sanitized = {};
    for (const key in obj) {
      sanitized[key] = deepXssSanitize(obj[key], filter);
    }
    return sanitized;
  }
  return obj;
}
