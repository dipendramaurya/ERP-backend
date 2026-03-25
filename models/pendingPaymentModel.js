import mongoose from "mongoose";

const pendingPaymentSchema = new mongoose.Schema(
  {
    student_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true
    },
    due_amount: {
      type: Number,
      required: true
    },
    due_date: {
      type: Date,
      required: true
    },
    status: {
      type: String,
      enum: ["pending", "partial", "paid", "overdue"],
      default: "pending"
    },
    paymentType: {
      type: String,
      enum: ["installment", "hostel", "uniform", "library"],
      required: true
    },
    title: {
      type: String,
      required: false
    },
    created_at: {
      type: Date,
      default: Date.now
    },
    updated_at: {
      type: Date,
      default: Date.now
    }
  },
  {
    timestamps: false,
    createdAt: "created_at",
    updatedAt: "updated_at"
  }
);

// ✅ FIX: prevent OverwriteModelError
const PendingPayment =
  mongoose.models.PendingPayment ||
  mongoose.model("PendingPayment", pendingPaymentSchema);

export default PendingPayment;
