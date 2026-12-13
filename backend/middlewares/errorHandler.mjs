import { logger } from "../utils/logger.mjs";

export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

export function errorHandler(err, req, res, _next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || "Internal server error";

  if (err.name === "CastError") {
    statusCode = 400;
    message = `Invalid ${err.path || "identifier"}`;
  } else if (err.name === "ValidationError") {
    statusCode = 400;
    message = "Validation failed";
  } else if (err.code === 11000) {
    statusCode = 409;
    message = "Duplicate resource conflict";
  }

  if (statusCode >= 500) {
    logger.error("Unhandled request error", {
      method: req.method,
      path: req.originalUrl,
      statusCode,
      error: err.message,
    });
  }

  const isProd = process.env.NODE_ENV === "production";
  res.status(statusCode).json({
    success: false,
    error: statusCode >= 500 && isProd ? "Internal server error" : message,
    message: statusCode >= 500 && isProd ? "Internal server error" : message,
  });
}
