import RolePermission from "../models/rolePermissionModel.js";
import User from "../models/userModel.js";
import AccessPermission from "../models/accessPermissionModel.js";
import { createAuditLog } from "../services/auditLogService.js"; // Import Audit Log Service

// Helper for logging actions to keep code clean
const logAction = async (data) => {
  try {
    await createAuditLog(data);
  } catch (err) {
    console.error(`Audit Log Failed [${data.actionPerformed}]:`, err.message);
  }
};

export const getMappedPermissionsByRole = (role) => {
    const normalizedRole = String(role || "").trim().toLowerCase();
    
    // Admin Identification
    const isAdmin = normalizedRole === "admin";
    const isMgmt = normalizedRole === "management" || isAdmin;
    const isDir = ["director / principal", "director", "principal"].includes(normalizedRole) || isAdmin;
    const isAcc = ["accounts head", "accountshead"].includes(normalizedRole) || isAdmin;
    const isAdm = ["admissions head", "admissionhead", "admission"].includes(normalizedRole) || isAdmin;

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
                { name: "Promote Students", permission: (isAdmin || isDir) ? "Yes" : "No" },
                { name: "Delete Student", permission: isAdmin ? "Yes" : "No" }
            ]
        },
        {
            moduleName: "Source Attribution",
            accessNames: [
                { name: "View Source Attribution", permission: "Yes" },
                { name: "Edit Source Attribution", permission: isMgmt ? "Yes" : (isAdm ? "Request" : "No") },
                { name: "Resolve Attribution Conflict", permission: (isMgmt || isDir) ? "Yes" : "No" }
            ]
        },
        {
            moduleName: "Fee Ledger",
            accessNames: [
                { name: "View Fee Ledger", permission: (isMgmt || isDir || isAcc) ? "Yes" : "No" },
                { name: "Edit Fee Structure", permission: isMgmt ? "Yes" : "Request" },
                { name: "Delete Fee Entry", permission: isAdmin ? "Yes" : "Request" }
            ]
        },
        {
            moduleName: "Payments",
            accessNames: [
                { name: "Record Payments", permission: (isMgmt || isAcc) ? "Yes" : "No" },
                { name: "Issue Fee Receipt", permission: (isMgmt || isAcc) ? "Yes" : "No" },
                { name: "Reprint Receipt", permission: (isMgmt || isDir || isAcc) ? "Yes" : "No" },
                { name: "Delete Payment Record", permission: isAdmin ? "Yes" : "Request" }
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
            // Sidebar Item: Role Permissions
            moduleName: "Role Permissions",
            accessNames: [
                { name: "View Role Permissions", permission: isAdmin  ? "Yes" : "No" },
                { name: "Edit Role Permissions", permission: isAdmin ? "Yes" : "No" }
            ]
        },
        {
            // Sidebar Item: User Management
            moduleName: "User Management",
            accessNames: [
                { name: "View User Management", permission: (isAdmin || isDir) ? "Yes" : "No" },
                { name: "Create/Edit User", permission: isAdmin ? "Yes" : "No" },
                { name: "Delete User", permission: isAdmin ? "Yes" : "No" }
            ]
        },
        {
            // Sidebar Item: Audit Logs
            moduleName: "Audit Logs",
            accessNames: [{ name: "View Audit Logs", permission: (isAdmin || isDir) ? "Yes" : "No" }]
        }
    ];
};

// Fetch permissions for all roles
export const getRolePermissions = async (req, res) => {
  try {
    const roles = await RolePermission.find();

    // Log the view action (Optional, but good for tracking who is checking permissions)
    await logAction({
      userId: req.user?._id,
      userName: req.user?.name,
      moduleName: "Role Permissions",
      actionPerformed: "Fetched all role permissions",
      ipAddress: req.ip,
    });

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

    // AUDIT LOG: Permissions update hone par log create karein
    await logAction({
      userId: req.user?._id,
      userName: req.user?.name,
      moduleName: "Role Permissions",
      actionPerformed: `Updated permissions for role: ${roleName}`,
      ipAddress: req.ip,
      details: { affectedUsers: matchedUserIds.length } // Extra context
    });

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