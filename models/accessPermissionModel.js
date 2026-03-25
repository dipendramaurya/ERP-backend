import mongoose from "mongoose";

const accessPermissionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    accessGranted: [
      {
        moduleName: {
          type: String,
          required: true,
          enum: [
            "Dashboard",
            "Students", 
            "Source Attribution", // Legacy value for backward compatibility
            "Sources", // New value
            "Fees",
            "Payments",
            "Receipts",
            "Collections",
            "Incentives",
            "Approvals",
            "Audit",
            "Conflicts",
            "Reports",
            "Reminders"
          ]
        },

        access: {
          type: [String], // Array of strings instead of single string
          required: true,
          enum: ["View", "Edit", "Delete"],
          default: []
        }
      }
    ]
  },
  {
    timestamps: {
      createdAt: "created_at",
      updatedAt: "updated_at"
    }
  }
);

const AccessPermission = mongoose.model("AccessPermission", accessPermissionSchema);

export default AccessPermission;
