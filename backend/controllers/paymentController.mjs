// controllers/paymentController.mjs
import Razorpay from "razorpay";
import { Booking } from "../models/Booking.mjs";
import { Schedule } from "../models/Schedule.mjs";
import { confirmBookingInternal } from "./bookingController.mjs";
import { sendBookingEmail } from "../utils/sendBookingEmail.mjs";
import crypto from "crypto";

let razorpayClientOverride = null;
let razorpayClientInstance = null;

export function setRazorpayClientForTests(client) {
  razorpayClientOverride = client;
}

export function getRazorpayClient() {
  if (razorpayClientOverride) return razorpayClientOverride;
  if (!razorpayClientInstance) {
    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
      throw new Error("Razorpay credentials are not configured");
    }
    razorpayClientInstance = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });
  }
  return razorpayClientInstance;
}

function timingSafeHexEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function createOrder(req, res, next) {
  try {
    const { bookingId } = req.body;
    const userId = req.user._id;

    if (!bookingId) return res.status(400).json({ error: "bookingId required" });

    const booking = await Booking.findById(bookingId);
    if (!booking) return res.status(404).json({ error: "Booking not found" });
    if (!booking.userId.equals(userId)) return res.status(403).json({ error: "Not your booking" });

    if (booking.bookingStatus !== "locked") {
      return res.status(400).json({ error: "Booking not in locked state" });
    }

    const schedule = await Schedule.findById(booking.scheduleId).lean();
    const cat = schedule.seatCategories.find((c) => c.type === booking.category);
    if (!cat) return res.status(400).json({ error: "Invalid category in booking" });

    const expected = cat.price * booking.seats.length;
    if (Math.abs(expected - booking.amountExpected) > 0.01) {
      booking.amountExpected = expected;
      await booking.save();
    }

    const amountPaise = Math.round(expected * 100);

    const order = await getRazorpayClient().orders.create({
      amount: amountPaise,
      currency: "INR",
      receipt: booking._id.toString(),
      payment_capture: 1,
    });

    booking.providerOrderId = order.id;
    await booking.save();

    return res.json({ order });
  } catch (err) {
    console.error("Error in createOrder:", err);
    next(err);
  }
}

export async function razorpayWebhook(req, res) {
  try {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret) {
      return res.status(503).json({ message: "Webhook secret is not configured" });
    }

    const signature = req.headers["x-razorpay-signature"];
    const rawBody = Buffer.isBuffer(req.body) ? req.body : req.rawBody;
    if (!signature || !rawBody || !Buffer.isBuffer(rawBody)) {
      return res.status(400).json({ message: "Invalid signature or payload" });
    }

    const expectedSignature = crypto
      .createHmac("sha256", secret)
      .update(rawBody)
      .digest("hex");

    if (!timingSafeHexEqual(String(signature), expectedSignature)) {
      return res.status(400).json({ message: "Invalid signature" });
    }

    let event;
    try {
      event = JSON.parse(rawBody.toString("utf8"));
    } catch {
      return res.status(400).json({ message: "Invalid JSON payload" });
    }

    if (event.event === "payment.captured" || event.event === "order.paid") {
      const paymentEntity = event.payload?.payment?.entity;
      const orderEntity = event.payload?.order?.entity;
      const orderId = paymentEntity?.order_id || orderEntity?.id;
      const paymentId = paymentEntity?.id || orderEntity?.id;
      const amountPaise = paymentEntity?.amount ?? orderEntity?.amount_paid;

      if (!orderId || !paymentId || typeof amountPaise !== "number") {
        return res.status(400).json({ message: "Incomplete payment webhook payload" });
      }

      const booking = await Booking.findOne({ providerOrderId: orderId });
      if (!booking) return res.status(404).json({ message: "Booking not found" });

      const result = await confirmBookingInternal({
        bookingId: booking._id,
        userId: booking.userId,
        amount: amountPaise / 100,
        provider: "razorpay",
        transactionId: paymentId,
      });

      if (result?.refundRequired) {
        return res.json({
          status: "refund_required",
          refundRequired: true,
          message: result.reason,
          bookingId: booking._id,
        });
      }

      return res.json({ status: "ok", duplicate: Boolean(result?.alreadyConfirmed) });
    }

    res.json({ status: "ok" });
  } catch (err) {
    console.error("Webhook processing error:", err);
    res.status(500).json({ message: "Webhook processing failed" });
  }
}

// ✅ Confirm payment endpoint called from frontend
export async function confirmPayment(req, res) {
  try {
    const bookingId = req.body.bookingId;
    const paymentId = req.body.paymentId || req.body.razorpay_payment_id;
    const orderId = req.body.orderId || req.body.razorpay_order_id;
    const signature = req.body.signature || req.body.razorpay_signature;

    if (!bookingId || !paymentId || !orderId || !signature) {
      return res.status(400).json({
        error: "bookingId, orderId, paymentId, and signature are required",
      });
    }

    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keySecret) {
      return res.status(500).json({ error: "Payment configuration error" });
    }

    const booking = await Booking.findById(bookingId)
      .populate({
        path: "scheduleId",
        populate: { path: "movieId", select: "title" },
      })
      .populate("userId", "name email");

    if (!booking) return res.status(404).json({ error: "Booking not found" });

    // Verify booking ownership
    const ownerId = booking.userId?._id || booking.userId;
    if (!ownerId || !ownerId.equals(req.user._id)) {
      return res.status(403).json({ error: "Not your booking" });
    }

    // Verify provider order ID matches booking
    if (!booking.providerOrderId || booking.providerOrderId !== orderId) {
      return res.status(400).json({ error: "Order ID mismatch" });
    }

    // Verify Razorpay Checkout HMAC signature
    const expectedSignature = crypto
      .createHmac("sha256", keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    if (!timingSafeHexEqual(signature, expectedSignature)) {
      return res.status(400).json({ error: "Invalid payment signature" });
    }

    // Verify payment details & amount from Razorpay API
    const payment = await getRazorpayClient().payments.fetch(paymentId);
    if (!payment || payment.order_id !== orderId) {
      return res.status(400).json({ error: "Payment order mismatch" });
    }
    if (payment.status !== "captured" && payment.status !== "authorized") {
      return res.status(400).json({ error: "Payment is not captured" });
    }
    if (payment.currency && payment.currency !== "INR") {
      return res.status(400).json({ error: "Invalid payment currency" });
    }

    const verifiedAmount = Number(payment.amount) / 100;
    if (
      !Number.isFinite(verifiedAmount) ||
      Math.abs(verifiedAmount - booking.amountExpected) > 0.01
    ) {
      return res.status(400).json({ error: "Payment amount mismatch" });
    }
    if (
      req.body.amount !== undefined &&
      Math.abs(Number(req.body.amount) - booking.amountExpected) > 0.01
    ) {
      return res.status(400).json({ error: "Requested amount mismatch" });
    }

    const result = await confirmBookingInternal({
      bookingId,
      userId: ownerId,
      amount: verifiedAmount,
      provider: "razorpay",
      transactionId: paymentId,
    });

    if (result?.refundRequired) {
      return res.status(409).json({
        success: false,
        refundRequired: true,
        message: result.reason || "Seat lock expired; payment flagged for refund",
        bookingId: booking._id,
        transactionId: paymentId,
      });
    }

    res.json({
      success: true,
      message: "Booking confirmed",
      bookingId: booking._id,
      transactionId: paymentId,
    });
  } catch (err) {
    console.error("Confirm payment error:", err);
    res.status(500).json({ error: "Booking confirmation failed" });
  }
}


