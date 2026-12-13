import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireRole } from "../middlewares/auth.mjs";
import { validate, objectIdSchema } from "../middlewares/validate.mjs";
import {
  getDashboardSummary,
  getSchedules,
  getSeatMapDetails,
  getBookings,
  getPayments,
  getUsers,
  toggleMovieBookingStatus,
} from "../controllers/adminController.mjs";

const router = Router();

router.get("/summary", requireAuth, requireRole("admin"), getDashboardSummary);
router.get("/schedules", requireAuth, requireRole("admin"), getSchedules);
router.get(
  "/schedules/:scheduleId/seats",
  requireAuth,
  requireRole("admin"),
  validate({ params: z.object({ scheduleId: objectIdSchema }) }),
  getSeatMapDetails
);
router.get("/bookings", requireAuth, requireRole("admin"), getBookings);
router.get("/payments", requireAuth, requireRole("admin"), getPayments);
router.get("/users", requireAuth, requireRole("admin"), getUsers);
router.patch(
  "/movie/:id/toggle",
  requireAuth,
  requireRole("admin"),
  validate({ params: z.object({ id: objectIdSchema }) }),
  toggleMovieBookingStatus
);

export default router;
