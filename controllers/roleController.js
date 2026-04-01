import RolePermission from "../models/rolePermissionModel.js";
import User from "../models/userModel.js";
import AccessPermission from "../models/accessPermissionModel.js";

export const getMappedPermissionsByRole = (role) => {
    const normalizedRole = String(role || "").trim().toLowerCase();
    const isMgmt = normalizedRole === "management" || normalizedRole === "admin";
    const isDir = normalizedRole === "director / principal" || normalizedRole === "director" || normalizedRole === "principal";
    const isAcc = normalizedRole === "accounts head" || normalizedRole === "accountshead";
    const isAdm = normalizedRole === "admissions head" || normalizedRole === "admissionhead" || normalizedRole === "admission";

    return [
        {
            moduleName: "Dashboard",
            accessNames: [{ name: "View Dashboard", permission: "Yes" }]
        },
        {
            moduleName: "Students",
            accessNames: [
                { name: "View Student Mobile", permission: isMgmt ? "Yes" : "No" },
                { name: "View Student Email", permission: isMgmt ? "Yes" : "No" },
                { name: "Edit Student Details", permission: isMgmt ? "Yes" : "No" },
                { name: "Delete Student", permission: isMgmt ? "Yes" : "No" } // Added Delete
            ]
        },
        {
            moduleName: "Source Attribution",
            accessNames: [
                { name: "View Source Attribution", permission: "Yes" },
                { name: "Edit Source Attribution", permission: isMgmt ? "Yes" : (isAdm ? "Request Only" : "No") },
                { name: "Resolve Attribution Conflict", permission: (isMgmt || isDir) ? "Yes" : "No" }
            ]
        },
        {
            moduleName: "Fee Ledger",
            accessNames: [
                { name: "View Fee Ledger", permission: (isMgmt || isDir || isAcc) ? "Yes" : "No" },
                { name: "Edit Fee Structure", permission: isMgmt ? "Yes" : "Request" },
                { name: "Delete Fee Entry", permission: isMgmt ? "Yes" : "Request" } // Added Delete
            ]
        },
        {
            moduleName: "Payments",
            accessNames: [
                { name: "Record Payments", permission: (isMgmt || isAcc) ? "Yes" : "No" },
                { name: "Issue Fee Receipt", permission: (isMgmt || isAcc) ? "Yes" : "No" },
                { name: "Reprint Receipt", permission: (isMgmt || isDir || isAcc) ? "Yes" : "No" },
                { name: "Delete Payment Record", permission: isMgmt ? "Yes" : "Request" } // Added Delete
            ]
        },
        {
            moduleName: "Pending Payments",
            accessNames: [
                { name: "View Dues Reports", permission: (isMgmt || isDir || isAcc) ? "Yes" : "No" },
                { name: "Request Receipt Correction", permission: (isMgmt || isDir || isAcc) ? "Yes" : "No" },
                { name: "Download Reports", permission: isMgmt ? "Yes" : "No" }
            ]
        },
        {
            moduleName: "Reminders",
            accessNames: [{ name: "Send Manual Reminder", permission: (isMgmt || isDir || isAcc) ? "Yes" : "No" }]
        },
        {
            moduleName: "Approvals",
            accessNames: [
                { name: "Approve Receipt Correction", permission: (isMgmt || isDir) ? "Yes" : "No" },
                { name: "Approve Incentive", permission: (isMgmt || isDir) ? "Yes" : "No" },
                { name: "Approve Change Request", permission: (isMgmt || isDir) ? "Yes" : "No" },
                { name: "Final OTP Approval", permission: (isMgmt || isDir) ? "Yes" : "No" }
            ]
        },
        {
            moduleName: "User Management",
            accessNames: [
                { name: "View Incentive Module", permission: (isMgmt || isDir) ? "Yes" : "No" },
                { name: "Request Record Change", permission: "Yes" },
                { name: "Delete Records", permission: "Request" }
            ]
        },
        {
            moduleName: "Audit Logs",
            accessNames: [{ name: "View Audit Logs", permission: (isMgmt || isDir) ? "Yes" : "No" }]
        }
    ];
};

// Fetch permissions for all roles
export const getRolePermissions = async (req, res) => {
  try {
    const roles = await RolePermission.find();
    res.status(200).json({ success: true, data: roles });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Error fetching roles" });
  }
};

// Update permissions for a specific role (Bulk Update)
export const updateRolePermissions = async (req, res) => {
  try {
    const { roleName, accessGranted } = req.body;

    if (!roleName) {
      return res.status(400).json({ success: false, message: "roleName is required" });
    }

    const updatedRole = await RolePermission.findOneAndUpdate(
      { roleName },
      { accessGranted },
      { upsert: true, new: true, runValidators: true }
    );

    const normalizedRoleName = String(roleName || "").trim().toLowerCase().replace(/\s+/g, "");
    const users = await User.find().select("_id role");
    const matchedUserIds = users
      .filter((user) =>
        String(user.role || "").trim().toLowerCase().replace(/\s+/g, "") === normalizedRoleName
      )
      .map((user) => user._id);

    if (matchedUserIds.length > 0) {
      const bulkOps = matchedUserIds.map((userId) => ({
        updateOne: {
          filter: { userId },
          update: { $set: { accessGranted } },
          upsert: true,
        },
      }));

      await AccessPermission.bulkWrite(bulkOps);
    }

    res.status(200).json({
      success: true,
      message: `${roleName} permissions updated for role template${matchedUserIds.length ? ` and ${matchedUserIds.length} user(s)` : ""}`,
      data: updatedRole
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Update failed" });
  }
};
