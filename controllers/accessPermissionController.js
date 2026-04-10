import AccessPermission from "../models/accessPermissionModel.js";

/// Helper function to map Excel sheet data based on user roles.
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
                { name: "Promote Students", permission: (isAdmin || isMgmt) ? "Yes" : "No" },
                { name: "Delete Student", permission: isMgmt ? "Yes" : "No" }
            ]
        },
        {
            moduleName: "Source Attribution",
            accessNames: [
                { name: "View Source Attribution", permission: "Yes" },
                { name: "Edit Source Attribution", permission: isMgmt ? "Yes" : (isAdm ? "Request " : "No") },
                { name: "Resolve Attribution Conflict", permission: (isMgmt || isDir) ? "Yes" : "No" }
            ]
        },
        {
            moduleName: "Fee Ledger",
            accessNames: [
                { name: "View Fee Ledger", permission: (isMgmt || isDir || isAcc) ? "Yes" : "No" },
                { name: "Edit Fee Structure", permission: isMgmt ? "Yes" : "Request" },
                { name: "Delete Fee Entry", permission: isMgmt ? "Yes" : "Request" }
            ]
        },
        {
            moduleName: "Payments",
            accessNames: [
                { name: "Record Payments", permission: (isMgmt || isAcc) ? "Yes" : "No" },
                { name: "Issue Fee Receipt", permission: (isMgmt || isAcc) ? "Yes" : "No" },
                { name: "Reprint Receipt", permission: (isMgmt || isDir || isAcc) ? "Yes" : "No" },
                { name: "Delete Payment Record", permission: isMgmt ? "Yes" : "Request" }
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

// 1. Get permissions by userId (For Sidebar)
export const getPermissionsByUserId = async (req, res) => {
  try {
    const { userId } = req.params;
    const permissions = await AccessPermission.findOne({ userId })
      .populate('userId', 'email role name')
      .lean();

    if (!permissions) {
      return res.status(404).json({ success: false, message: "No permissions found" });
    }
    res.status(200).json({ success: true, data: permissions });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to fetch permissions" });
  }
};

// 2. Create or Update
export const createOrUpdatePermissions = async (req, res) => {
  try {
    const { userId, role, accessGranted } = req.body;

    if (!userId) {
      return res.status(400).json({ success: false, message: "userId is required" });
    }

    const finalAccessData = (accessGranted && Array.isArray(accessGranted)) 
        ? accessGranted 
        : getMappedPermissionsByRole(role);

    const permissions = await AccessPermission.findOneAndUpdate(
      { userId },
      { 
        userId, 
        accessGranted: finalAccessData,
        updated_at: new Date() 
      },
      { upsert: true, new: true, runValidators: true }
    ).populate('userId', 'email role name');

    res.status(200).json({
      success: true,
      data: permissions,
      message: "Permissions updated successfully"
    });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to update permissions" });
  }
};

// 3. Delete Permissions
export const deletePermissions = async (req, res) => {
  try {
    const { userId } = req.params;
    const result = await AccessPermission.deleteOne({ userId });

    if (result.deletedCount === 0) {
      return res.status(404).json({ success: false, message: "Record not found" });
    }
    res.status(200).json({ success: true, message: "Permissions deleted successfully" });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to delete permissions" });
  }
};

// 4. Get All Permissions (Admin View) + PAGINATION
export const getAllPermissions = async (req, res) => {
  try {

    const { page = 1, limit = 10 } = req.query;

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const permissions = await AccessPermission.find({})
      .populate('userId', 'email role name')
      .skip(skip)
      .limit(parseInt(limit))
      .lean();

    const total = await AccessPermission.countDocuments();

    res.status(200).json({
      success: true,
      count: permissions.length,
      total: total,
      page: parseInt(page),
      pages: Math.ceil(total / parseInt(limit)),
      data: permissions
    });

  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to fetch all permissions" });
  }
};

// 5. Check Module Access
export const checkModuleAccess = async (req, res) => {
  try {
    const { userId, moduleName, permissionName } = req.body;

    const permissions = await AccessPermission.findOne({ userId });
    if (!permissions) return res.status(404).json({ hasAccess: false });

    const module = permissions.accessGranted.find(m => m.moduleName === moduleName);
    if (!module) return res.status(200).json({ hasAccess: false });

    const specificPerm = module.accessNames.find(a => a.name === permissionName);

    res.status(200).json({
      success: true,
      hasAccess: specificPerm?.permission === "Yes",
      permissionStatus: specificPerm ? specificPerm.permission : "No"
    });
  } catch (error) {
    res.status(500).json({ success: false, message: "Check failed" });
  }
};