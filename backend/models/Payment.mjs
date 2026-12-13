// model/Payment.mjs
import mongoose from "mongoose";

const paymentSchema = new mongoose.Schema(
  {
    bookingId: { type: mongoose.Schema.Types.ObjectId, ref: "Booking", required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    amount: { type: Number, required: true },
    provider: { type: String, enum: ["razorpay", "stripe"], required: true },
    transactionId: { type: String, required: true },
    status: { type: String, enum: ["success", "failed", "refund_required"], required: true },
  },
  { timestamps: true }
);

// 🔹 Indexes
paymentSchema.index({ bookingId: 1 }, { unique: true });
paymentSchema.index({ transactionId: 1 }, { unique: true });
paymentSchema.index({ userId: 1 });
paymentSchema.index({ createdAt: -1 });
paymentSchema.index({ status: 1, createdAt: 1 });

export const Payment = mongoose.model("Payment", paymentSchema);