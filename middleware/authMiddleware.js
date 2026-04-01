import jwt from "jsonwebtoken";
import User from "../models/userModel.js";
import AccessPermission from "../models/accessPermissionModel.js";

// 🔹 PROTECT ROUTE
export const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer")
  ) {
    token = req.headers.authorization.split(" ")[1];
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Not authorized, no token",
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = await User.findById(decoded.id).select("-password");

    if (!req.user) {
      return res.status(401).json({ success: false, message: "User not found" });
    }

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Token invalid or expired",
    });
  }
};

// 🔹 PERMISSION BASED ACCESS
export const authorizePermission = (moduleName, permissionName) => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({ success: false, message: "Not authorized" });
      }

      const permissions = await AccessPermission.findOne({ userId: req.user._id }).lean();
      
      if (!permissions) {
        console.log(`❌ No permissions found for User ID: ${req.user._id}`);
        return res.status(403).json({ success: false, message: "Access denied: No permissions record" });
      }

      const module = permissions.accessGranted.find((m) => m.moduleName === moduleName);
      if (!module) {
        return res.status(403).json({ success: false, message: `Access denied: Module ${moduleName} not found` });
      }

      const specificPerm = module.accessNames.find((a) => a.name === permissionName);
      
      // Check for "Yes" case-insensitively just in case
      if (!specificPerm || specificPerm.permission.toLowerCase() !== "yes") {
        return res.status(403).json({ success: false, message: "Access denied: Insufficient permission" });
      }

      next();
    } catch (error) {
      console.error("Permission check error:", error);
      res.status(500).json({ success: false, message: "Internal Server Error in permissions" });
    }
  };
};

// 🔹 ROLE BASED ACCESS (Fixed the 'next' crash)
export const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    // Check if req.user exists before accessing role
    if (!req.user) {
      return res.status(401).json({ success: false, message: "User context missing" });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Role (${req.user.role}) is not allowed to access this resource`,
      });
    }

    next();
  };
};