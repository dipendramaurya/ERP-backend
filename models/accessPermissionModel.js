import mongoose from "mongoose";

const accessPermissionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    accessGranted: {
      type: [
        {
          moduleName: { type: String, required: true },
          accessNames: [
            {
              name: { type: String, required: true },
              permission: { 
                type: String, 
                enum: ["Yes", "No", "Request", ], 
                default: "No" 
              }
            }
          ]
        }
      ],
      default: [
        {
          moduleName: "Dashboard",
          accessNames: [{ name: "View Dashboard", permission: "No" }]
        },
        {
          moduleName: "Students",
          accessNames: [
            { name: "View Student Mobile", permission: "No" },
            { name: "View Student Email", permission: "No" },
            { name: "Edit Student Details", permission: "No" },
            {name: "Promote Students", permission: "No" }, // Added Promote
            { name: "Delete Student", permission: "No" } // Added Delete
          ]
        },
        {
          moduleName: "Source Attribution",
          accessNames: [
            { name: "View Source Attribution", permission: "No" },
            { name: "Edit Source Attribution", permission: "No" },
            { name: "Resolve Attribution Conflict", permission: "No" }
          ]
        },
        {
          moduleName: "Fee Ledger",
          accessNames: [
            { name: "View Fee Ledger", permission: "No" },
            { name: "Edit Fee Structure", permission: "No" },
            { name: "Delete Fee Entry", permission: "No" } // Added Delete
          ]
        },
        {
          moduleName: "Payments",
          accessNames: [
            { name: "Record Payments", permission: "No" },
            { name: "Issue Fee Receipt", permission: "No" },
            { name: "Reprint Receipt", permission: "No" },
            { name: "Delete Payment Record", permission: "No" } // Added Delete
          ]
        },
        {
          moduleName: "Pending Payments",
          accessNames: [
            { name: "View Dues Reports", permission: "No" },
            { name: "Request Receipt Correction", permission: "No" },
            { name: "Download Reports", permission: "No" }
          ]
        },
        {
          moduleName: "Reminders",
          accessNames: [
            { name: "Send Manual Reminder", permission: "No" }
          ]
        },
        {
          moduleName: "Approvals",
          accessNames: [
            { name: "Approve Receipt Correction", permission: "No" },
            { name: "Approve Incentive", permission: "No" },
            { name: "Approve Change Request", permission: "No" },
            { name: "Final OTP Approval", permission: "No" }
          ]
        },
        {
          moduleName: "User Management",
          accessNames: [
            { name: "View Incentive Module", permission: "No" },
            { name: "Request Record Change", permission: "No" },
            { name: "Delete Records", permission: "No" }
          ]
        },
        {
          moduleName: "Audit Logs",
          accessNames: [{ name: "View Audit Logs", permission: "No" }]
        }
      ]
    }
  },
  { 
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" } 
  }
);

const AccessPermission = mongoose.model("AccessPermission", accessPermissionSchema);

export default AccessPermission;