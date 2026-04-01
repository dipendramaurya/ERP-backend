import mongoose from "mongoose";

const rolePermissionSchema = new mongoose.Schema(
  {
    roleName: { type: String, required: true, unique: true },
    accessGranted: [
      {
        moduleName: { type: String, required: true },
        accessNames: [
          {
            name: { type: String, required: true },
            permission: { type: String, default: "No" }
          }
        ]
      }
    ]
  },
  { timestamps: true }
);

const RolePermission = mongoose.model("RolePermission", rolePermissionSchema);

export default RolePermission;
