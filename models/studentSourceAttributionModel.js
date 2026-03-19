import mongoose from "mongoose";

const studentSourceAttributionSchema = new mongoose.Schema(
  {
    student_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true
    },
    primary_source: String,
    secondary_source: String,
    referral_name: String,
    referral_mobile: String,
    referral_category: String,
    referral_code: String, // auto-generated unique code for referral
    evidence_note: String,
    attribution_status: {
      type: String,
      enum: ["draft", "finalized"],
      default: "draft"
    },
    finalized_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User"
    },
    finalized_at: Date
  },
  { timestamps: true }
);

export default mongoose.model(
  "StudentSourceAttribution",
  studentSourceAttributionSchema
);