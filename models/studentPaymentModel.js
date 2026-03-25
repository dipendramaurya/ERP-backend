import mongoose from "mongoose";

const studentPaymentSchema = new mongoose.Schema(
  {
    student_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true
    },

    fee_structure_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "StudentFeeStructure",
      // required: true
    },

    installment_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "StudentFeeInstallment"
    },

    receipt_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Receipt",
      default: null
    },

    payment_date: {
      type: Date,
      required: true
    },

    amount: {
      type: Number,
      required: true
    },

    payment_mode: {
      type: String,
      enum: ["cash", "upi", "card", "bank_transfer", "cheque"]
    },

    transaction_reference: {
      type: String
    },

    bank_name: {
      type: String
    },

    remarks: {
      type: String
    },

    entered_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User"
    },

    verified_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User"
    }
  },
  {
    timestamps: {
      createdAt: "created_at",
      updatedAt: "updated_at"
    }
  }
);

export default mongoose.model("StudentPayment", studentPaymentSchema);