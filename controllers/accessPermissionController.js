import AccessPermission from "../models/accessPermissionModel.js";

// Get permissions by userId
export const getPermissionsByUserId = async (req, res) => {
  try {
    const { userId } = req.params;

    const permissions = await AccessPermission.findOne({ userId })
      .populate('userId', 'email role')
      .lean();

    if (!permissions) {
      return res.status(404).json({
        success: false,
        message: "No permissions found for this user"
      });
    }

    res.status(200).json({
      success: true,
      data: permissions
    });
  } catch (error) {
    console.error("Error fetching permissions:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch permissions"
    });
  }
};

// Create or update permissions for a user
export const createOrUpdatePermissions = async (req, res) => {
  try {
    const { userId, accessGranted } = req.body;

    if (!userId || !accessGranted || !Array.isArray(accessGranted)) {
      return res.status(400).json({
        success: false,
        message: "userId and accessGranted array are required"
      });
    }

    // Convert comma-separated access strings to arrays
    const processedAccessGranted = accessGranted.map(item => ({
      moduleName: item.moduleName,
      access: typeof item.access === 'string' 
        ? item.access.split(',').map(a => a.trim()).filter(a => a)
        : item.access
    }));

    const permissions = await AccessPermission.findOneAndUpdate(
      { userId },
      { 
        userId,
        accessGranted: processedAccessGranted,
        updated_at: new Date()
      },
      { 
        upsert: true, 
        new: true,
        runValidators: true
      }
    ).populate('userId', 'email role');

    res.status(200).json({
      success: true,
      data: permissions,
      message: "Permissions updated successfully"
    });
  } catch (error) {
    console.error("Error updating permissions:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update permissions"
    });
  }
};

// Delete permissions for a user
export const deletePermissions = async (req, res) => {
  try {
    const { userId } = req.params;

    const result = await AccessPermission.deleteOne({ userId });

    if (result.deletedCount === 0) {
      return res.status(404).json({
        success: false,
        message: "No permissions found for this user"
      });
    }

    res.status(200).json({
      success: true,
      message: "Permissions deleted successfully"
    });
  } catch (error) {
    console.error("Error deleting permissions:", error);
    res.status(500).json({
      success: false,
      message: "Failed to delete permissions"
    });
  }
};

// Get all permissions (for admin view)
export const getAllPermissions = async (req, res) => {
  try {
    const permissions = await AccessPermission.find({})
      .populate('userId', 'email role')
      .lean();

    res.status(200).json({
      success: true,
      data: permissions
    });
  } catch (error) {
    console.error("Error fetching all permissions:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch permissions"
    });
  }
};

// Check if user has specific access for a module
export const checkModuleAccess = async (req, res) => {
  try {
    const { userId, moduleName, accessType } = req.body;

    if (!userId || !moduleName || !accessType) {
      return res.status(400).json({
        success: false,
        message: "userId, moduleName, and accessType are required"
      });
    }

    const permissions = await AccessPermission.findOne({ userId });

    if (!permissions) {
      return res.status(404).json({
        success: false,
        message: "No permissions found for this user"
      });
    }

    const modulePermission = permissions.accessGranted.find(
      perm => perm.moduleName === moduleName && perm.access === accessType
    );

    res.status(200).json({
      success: true,
      hasAccess: !!modulePermission,
      message: modulePermission ? "Access granted" : "Access denied"
    });
  } catch (error) {
    console.error("Error checking module access:", error);
    res.status(500).json({
      success: false,
      message: "Failed to check module access"
    });
  }
};
