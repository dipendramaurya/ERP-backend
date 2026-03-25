import mongoose from "mongoose";

const studentFeeStructureSchema = new mongoose.Schema(
  {
    student_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true
    },

    ap_sheet_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "APSheet"
    },

    course_fee: {
      type: Number,
      default: 0
    },

    admission_fee: {
      type: Number,
      default: 0
    },

    tuition_fee: {
      type: Number,
      default: 0
    },

    exam_fee: {
      type: Number,
      default: 0
    },

    hostel_fee: {
      type: Number,
      default: 0
    },

    transport_fee: {
      type: Number,
      default: 0
    },

    other_fee: {
      type: Number,
      default: 0
    },

    gross_total: {
      type: Number
    },

    scholarship_amount: {
      type: Number,
      default: 0
    },

    concession_amount: {
      type: Number,
      default: 0
    },

    net_total: {
      type: Number
    },

    currency: {
      type: String,
      default: "INR"
    },

    utr_number: {
      type: String
    },

    status: {
      type: String,
      enum: ["active", "inactive"],
      default: "active"
    },

    effective_from: {
      type: Date
    },

    created_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User"
    },

    updated_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User"
    },

    uniform_fees: {
      type: Number,
      default: 6600
    },

    isUniformFeesPaid: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: {
      createdAt: "created_at",
      updatedAt: "updated_at"
    }
  }
);

// ✅ FIX: prevent OverwriteModelError
const StudentFeeStructure =
  mongoose.models.StudentFeeStructure ||
  mongoose.model("StudentFeeStructure", studentFeeStructureSchema);

export default StudentFeeStructure;