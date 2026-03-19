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
            "Sources",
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
          type: String,
          required: true,
          enum: ["View", "Edit", "Delete"]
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
