//bookingRouter.mjs
import express from "express";
import { z } from "zod";
import { requireAuth } from "../middlewares/auth.mjs";
import { validate, objectIdSchema } from "../middlewares/validate.mjs";
import { postLock } from "../controllers/lockController.mjs";
import { getUserBookings, cancelBooking } from "../controllers/bookingController.mjs";

const router = express.Router();

const lockSchema = z.object({
  scheduleId: objectIdSchema,
  category: z.enum(["prime", "classic"]),
  seats: z.array(z.string().trim().min(2).max(6)).min(1).max(20),
});

const cancelParamsSchema = z.object({
  id: objectIdSchema,
});

// Seat Locking / Booking creation
router.post("/lock", requireAuth, validate({ body: lockSchema }), postLock);
router.get("/my", requireAuth, getUserBookings); // fetch last 5 bookings
router.post(
  "/cancel/:id",
  requireAuth,
  validate({ params: cancelParamsSchema }),
  cancelBooking
); // cancel booking

export default router;
