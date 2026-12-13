import express from "express";
import { z } from "zod";
import { requireAuth } from "../middlewares/auth.mjs";
import { validate, objectIdSchema } from "../middlewares/validate.mjs";
import { createOrder, razorpayWebhook, confirmPayment } from "../controllers/paymentController.mjs";

const router = express.Router();

const createOrderSchema = z.object({
  bookingId: objectIdSchema,
});

const confirmPaymentSchema = z
  .object({
    bookingId: objectIdSchema,
    paymentId: z.string().trim().min(1).optional(),
    razorpay_payment_id: z.string().trim().min(1).optional(),
    orderId: z.string().trim().min(1).optional(),
    razorpay_order_id: z.string().trim().min(1).optional(),
    signature: z.string().trim().min(1).optional(),
    razorpay_signature: z.string().trim().min(1).optional(),
    amount: z.coerce.number().positive().optional(),
  })
  .refine(
    (d) =>
      Boolean(d.paymentId || d.razorpay_payment_id) &&
      Boolean(d.orderId || d.razorpay_order_id) &&
      Boolean(d.signature || d.razorpay_signature),
    {
      message: "bookingId, orderId, paymentId, and signature are required",
    }
  );

router.post(
  "/create-order",
  requireAuth,
  validate({ body: createOrderSchema }),
  createOrder
);
router.post("/razorpay/webhook", razorpayWebhook);
router.post(
  "/confirm",
  requireAuth,
  validate({ body: confirmPaymentSchema }),
  confirmPayment
);

export default router;
