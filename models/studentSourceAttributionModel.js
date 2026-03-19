import mongoose from "mongoose";

const studentSourceAttributionSchema = new mongoose.Schema(
  {
    student_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true
    },
    referral_flag: {
      type: Boolean,
      default: false
    },
    primary_source: String,
    secondary_source: String,
    referral_name: String,
    referral_mobile: String,
    referral_category: String,
    referral_code: String, 
    evidence_note: String,
    
    attribution_status: {
      type: String,
      enum: ["draft", "finalized"],
      default: "draft"
    },
    is_locked: {
      type: Boolean,
      default: false
    },
    locked_at: Date,
    
    final_primary_source: String,
    final_secondary_source: String,
    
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