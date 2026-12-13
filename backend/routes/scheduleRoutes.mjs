import { Router } from "express";
import { z } from "zod";
import {
  createSchedule,
  getSchedules,
  getScheduleById,
  updateSchedule,
  deleteSchedule,
  getScheduleSummary,
  getScheduleSeatMap,
} from "../controllers/scheduleController.mjs";
import { requireAuth, requireRole } from "../middlewares/auth.mjs";
import { createLimiter, parseRateLimitNumber } from "../middlewares/rateLimit.mjs";
import { validate, objectIdSchema } from "../middlewares/validate.mjs";

const router = Router();

const scheduleLimiter = createLimiter({
  max: parseRateLimitNumber("RATE_LIMIT_SCHEDULE_MAX", 100),
  prefix: "rl:schedules:",
});

const idParamSchema = z.object({ id: objectIdSchema });
const scheduleIdParamSchema = z.object({ scheduleId: objectIdSchema });

const scheduleQuerySchema = z.object({
  movieId: objectIdSchema.optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.coerce.number().int().min(1).max(1000).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

const seatCategorySchema = z.object({
  type: z.enum(["prime", "classic"]),
  price: z.coerce.number().positive(),
  rows: z.coerce.number().int().min(1).max(26),
  cols: z.coerce.number().int().min(1).max(30),
});

const createScheduleSchema = z.object({
  movieId: objectIdSchema,
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  seatCategories: z.array(seatCategorySchema).min(1),
});

const updateScheduleSchema = createScheduleSchema.partial();

/**
 * Admin static/nested routes (registered BEFORE /:id to prevent shadowing)
 */
router.get("/admin/summary", requireAuth, requireRole("admin"), getScheduleSummary);
router.get(
  "/admin/:scheduleId/seats",
  requireAuth,
  requireRole("admin"),
  validate({ params: scheduleIdParamSchema }),
  getScheduleSeatMap
);

/**
 * Public Routes
 */
router.get("/", scheduleLimiter, validate({ query: scheduleQuerySchema }), getSchedules);
router.get("/:id", scheduleLimiter, validate({ params: idParamSchema }), getScheduleById);

/**
 * Admin CRUD Routes
 */
router.post(
  "/",
  requireAuth,
  requireRole("admin"),
  validate({ body: createScheduleSchema }),
  createSchedule
);
router.put(
  "/:id",
  requireAuth,
  requireRole("admin"),
  validate({ params: idParamSchema, body: updateScheduleSchema }),
  updateSchedule
);
router.delete(
  "/:id",
  requireAuth,
  requireRole("admin"),
  validate({ params: idParamSchema }),
  deleteSchedule
);

export default router;
