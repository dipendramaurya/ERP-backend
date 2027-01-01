// controllers/authController.js
import User from "../models/userModel.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { sendWhatsAppOTP } from "../services/whatsappService.js";
import { createAuditLog } from "../services/auditLogService.js";

// Helper for error logs to keep code clean
const logAction = async (data) => {
  try {
    await createAuditLog(data);
  } catch (err) {
    console.error(`Audit Log Failed [${data.actionPerformed}]:`, err.message);
  }
};

// REGISTER USER
export const registerUser = async (req, res, next) => {
  try {
    const { name, email, password, phoneNumber, role } = req.body;

    // Normalize email for consistency
    const normalizedEmail = email ? email.trim().toLowerCase() : "";

    const userExists = await User.findOne({ email: normalizedEmail });
    if (userExists) {
      return res.status(400).json({ success: false, message: "User already exists" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({
      name, 
      email: normalizedEmail, 
      password: hashedPassword, 
      phoneNumber, 
      role,
    });

    await logAction({
      userId: user._id,
      userName: user.name,
      moduleName: "Auth",
      actionPerformed: "User registered",
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      message: "User registered successfully",
      data: { id: user._id, name: user.name, email: user.email, role: user.role },
    });
  } catch (error) {
    next(error);
  }
};

// LOGIN (DIRECT SIGN IN - OTP BYPASSED & PASSWORD HARDCODED)
export const loginUser = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    
    // Normalize email to match MongoDB document
    const normalizedEmail = email ? email.trim().toLowerCase() : "";

    // 🔴 DEBUGGING LOGS FOR LOGIN
    console.log("\n==================== [LOGIN TRIGGERED] ====================");
    console.log("1. Frontend se aaya raw email :", email);
    console.log("2. Normalize hone ke baad email:", normalizedEmail);
    console.log("3. Backend jis Database se connected hai:", User.db.name);
    console.log("4. MongoDB Collection ka naam :", User.collection.name);

    const user = await User.findOne({ email: normalizedEmail });
    
    console.log("5. Database se mila User Data :", user);
    console.log("===========================================================\n");

    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    // Hardcoded Password Check (Bypassing bcrypt compare)
    if (password !== "123456") {
      return res.status(401).json({ success: false, message: "Invalid password" });
    }

    // Direct Token Generation since OTP is not needed
    const token = jwt.sign(
      { id: user._id, name: user.name, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );

    await logAction({
      userId: user._id,
      userName: user.name,
      moduleName: "Auth",
      actionPerformed: "User logged in directly (OTP Bypassed & Hardcoded Pass)",
      ipAddress: req.ip,
    });

    // Returning token and user directly to fulfill frontend hook expectations
    res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
    });
  } catch (error) {
    next(error);
  }
};

// VERIFY OTP (Kept as is to prevent any structural breakage, though not called now)
export const verifyOTP = async (req, res, next) => {
  try {
    const { email, otp } = req.body;
    const normalizedEmail = email ? email.trim().toLowerCase() : "";
    const user = await User.findOne({ email: normalizedEmail });

    if (!user || user.otp !== otp) {
      return res.status(400).json({ success: false, message: "Invalid OTP" });
    }

    user.otp = null; // Clear OTP after success
    await user.save();

    const token = jwt.sign(
      { id: user._id, name: user.name, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );

    await logAction({
      userId: user._id,
      userName: user.name,
      moduleName: "Auth",
      actionPerformed: "User logged in via OTP",
      ipAddress: req.ip,
    });

    res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
    });
  } catch (error) {
    next(error);
  }
};

// RESEND OTP (Kept as is to preserve complete controller code structure)
export const resendOTP = async (req, res, next) => {
  try {
    const { email } = req.body;
    const normalizedEmail = email ? email.trim().toLowerCase() : "";
    const user = await User.findOne({ email: normalizedEmail });

    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    user.otp = otp;
    await user.save();

    await sendWhatsAppOTP(user.phoneNumber, otp);

    await logAction({
      userId: user._id,
      userName: user.name,
      moduleName: "Auth",
      actionPerformed: "OTP resent to user",
      ipAddress: req.ip,
    });

    res.status(200).json({ success: true, message: "A new OTP has been sent", requiresOTP: true });
  } catch (error) {
    next(error);
  }
};