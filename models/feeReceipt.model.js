import mongoose from "mongoose";

const feeReceiptItemSchema = new mongoose.Schema({
  fee_head: {
    type: String,
    required: true
  },
  amount: {
    type: Number,
    required: true
  }
});

const feeReceiptSchema = new mongoose.Schema(
  {
    student_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true
    },

    payment_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "StudentPayment",
      required: true
    },

    receipt_no: {
      type: String,
      required: true,
      unique: true
    },

    receipt_date: {
      type: Date,
      default: Date.now
    },

    amount_received: {
      type: Number,
      required: true
    },

    payment_mode: {
      type: String,
      enum: ["cash", "upi", "card", "bank_transfer", "cheque"]
    },

    semester: {
      type: String,
      default: "I YEAR" 
    },

    issued_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User"
    },

    receipt_status: {
      type: String,
      enum: ["issued", "cancelled"],
      default: "issued"
    },

    reprint_count: {
      type: Number,
      default: 0
    },

    correction_requested: {
      type: Boolean,
      default: false
    },

    cancellation_requested: {
      type: Boolean,
      default: false
    },

    fee_receipt_items: [feeReceiptItemSchema]
  },
  {
    timestamps: {
      createdAt: "created_at",
      updatedAt: "updated_at"
    }
  }
);

/**
 * ⚠️ FINAL CHECK:
 * Is line ke niche koi bhi extra logic (like .post('save')) nahi hona chahiye.
 * Hum log sirf Controller se audit log bhejenge.
 */

export default mongoose.model("FeeReceipt", feeReceiptSchema);