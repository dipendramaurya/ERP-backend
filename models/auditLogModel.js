import mongoose from "mongoose";

const auditLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    userName: {
      type: String,
      required: true,
      trim: true,
    },

    moduleName: {
      type: String,
      required: true,
      trim: true,
    },

    actionPerformed: {
      type: String,
      required: true,
      trim: true,
    },

    ipAddress: {
      type: String,
      required: true,
    },

    actionPerformedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model("AuditLog", auditLogSchema);