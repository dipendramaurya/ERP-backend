// controllers/userController.js
import User from "../models/userModel.js";
import AccessPermission from "../models/accessPermissionModel.js";
import { createAuditLog } from "../services/auditLogService.js";
import { getMappedPermissionsByRole } from "./accessPermissionController.js";
import bcrypt from "bcryptjs"; // Bcrypt import karein

// GET ALL USERS
export const getUsers = async (req, res) => {
  try {
    const users = await User.find()
      .select("-password -otp -__v")
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: users.length,
      data: users,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// GET USER BY ID
export const getUserById = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select("-password -otp -__v");

    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    res.status(200).json({
      success: true,
      data: user,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// CREATE USER
export const createUser = async (req, res) => {
  try {
    const { name, email, phoneNumber, password, role } = req.body;

    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ success: false, message: "User with this email already exists" });
    }

    // ============================================================
    // PASSWORD HASHING (Added)
    // ============================================================
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Create new user with Hashed Password
    const user = new User({
      name,
      email,
      phoneNumber,
      password: hashedPassword, 
      role,
    });

    const savedUser = await user.save();

    // Auto access permission logic
    const defaultPermissions = getMappedPermissionsByRole(role);
    await AccessPermission.create({
      userId: savedUser._id,
      accessGranted: defaultPermissions,
    });

    // Remove sensitive fields from response
    const userResponse = savedUser.toObject();
    delete userResponse.password;
    delete userResponse.otp;
    delete userResponse.__v;

    // Audit log
    createAuditLog({
      userId: req.user._id,
      userName: req.user.name || "Admin",
      moduleName: "User Management",
      actionPerformed: `Created new user: ${name} (${email}) with role: ${role}`,
      ipAddress: req.ip,
    }).catch((err) => console.error("Audit log failed:", err.message));

    res.status(201).json({
      success: true,
      message: "User and Access Permissions created successfully",
      data: userResponse,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// UPDATE USER
export const updateUser = async (req, res) => {
  try {
    const { name, email, phoneNumber, password, role } = req.body;
    const userId = req.params.id;

    const existingUser = await User.findById(userId);
    if (!existingUser) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    if (email && email !== existingUser.email) {
      const emailExists = await User.findOne({ email, _id: { $ne: userId } });
      if (emailExists) {
        return res.status(400).json({ success: false, message: "User with this email already exists" });
      }
    }

    const updateData = {};
    if (name !== undefined) updateData.name = name;
    if (email !== undefined) updateData.email = email;
    if (phoneNumber !== undefined) updateData.phoneNumber = phoneNumber;
    if (role !== undefined) updateData.role = role;

    // ============================================================
    // PASSWORD UPDATE HASHING (Added)
    // ============================================================
    if (password !== undefined && password.trim() !== "") {
      const salt = await bcrypt.genSalt(10);
      updateData.password = await bcrypt.hash(password, salt);
    }

    const updatedUser = await User.findByIdAndUpdate(userId, updateData, {
      new: true,
      runValidators: true,
    }).select("-password -otp -__v");

    // Audit log logic
    const changes = [];
    if (name !== undefined && name !== existingUser.name) changes.push(`name: ${existingUser.name} → ${name}`);
    if (email !== undefined && email !== existingUser.email) changes.push(`email: ${existingUser.email} → ${email}`);
    if (role !== undefined && role !== existingUser.role) changes.push(`role: ${existingUser.role} → ${role}`);
    if (password !== undefined && password.trim() !== "") changes.push("password: updated");

    createAuditLog({
      userId: req.user._id,
      userName: req.user.name || "Admin",
      moduleName: "User Management",
      actionPerformed: `Updated user: ${existingUser.name}. Changes: ${changes.join(", ")}`,
      ipAddress: req.ip,
    }).catch((err) => console.error("Audit log failed:", err.message));

    res.status(200).json({
      success: true,
      message: "User updated successfully",
      data: updatedUser,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// DELETE USER
export const deleteUser = async (req, res) => {
  try {
    const userId = req.params.id;

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    if (userId === req.user._id.toString()) {
      return res.status(400).json({ success: false, message: "You cannot delete your own account" });
    }

    await User.findByIdAndDelete(userId);
    await AccessPermission.deleteOne({ userId });

    createAuditLog({
      userId: req.user._id,
      userName: req.user.name || "Admin",
      moduleName: "User Management",
      actionPerformed: `Deleted user: ${user.name} (${user.email}) and their permissions`,
      ipAddress: req.ip,
    }).catch((err) => console.error("Audit log failed:", err.message));

    res.status(200).json({
      success: true,
      message: "User and associated permissions deleted successfully",
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};