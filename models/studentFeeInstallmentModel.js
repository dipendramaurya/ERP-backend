import mongoose from "mongoose";

const installmentSchema = new mongoose.Schema({
  installment_no: {
    type: Number,
    required: true
  },

  title: {
    type: String
  },

  due_date: {
    type: Date
  },

  amount_due: {
    type: Number,
    default: 0
  },

  amount_paid: {
    type: Number,
    default: 0
  },

  balance_amount: {
    type: Number,
    default: 0
  },

  status: {
    type: String,
    enum: ["pending", "paid", "partial"],
    default: "pending"
  },

  grace_date: {
    type: Date
  }
});

const studentFeeInstallmentSchema = new mongoose.Schema(
  {
    student_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true
    },

    fee_structure_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "StudentFeeStructure"
    },

    installments: [installmentSchema], // array of installments

    remarks: {
      type: String
    }
  },
  {
    timestamps: {
      createdAt: "created_at",
      updatedAt: "updated_at"
    }
  }
);

export default mongoose.model(
  "StudentFeeInstallment",
  studentFeeInstallmentSchema
);