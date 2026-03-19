// controllers/authController.js
import User from "../models/userModel.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { sendWhatsAppOTP } from "../services/whatsappService.js";
import { createAuditLog } from "../services/auditLogService.js";

// REGISTER USER
export const registerUser = async (req, res) => {
  try {
    const { email, password, phoneNumber, role } = req.body;

    // Check if user already exists
    const userExists = await User.findOne({ email });
    if (userExists) {
      return res.status(400).json({
        success: false,
        message: "User already exists",
      });
    }

    // Hash password before saving
    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await User.create({
      email,
      password: hashedPassword,
      phoneNumber,
      role,
    });

    // AUDIT LOG: Log successful registration
    try {
      await createAuditLog({
        userId: user._id,
        userName: user.email,
        moduleName: "Auth",
        actionPerformed: "User registered",
        ipAddress: req.ip,
      });
    } catch (err) {
      console.error("Audit log failed for register:", err.message);
    }

    res.status(201).json({
      success: true,
      message: "User registered successfully",
      data: user,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// LOGIN (SEND OTP)
export const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Verify user exists
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // Check password validity
    const match = await bcrypt.compare(password, user.password);
    if (!match) {
      return res.status(401).json({
        success: false,
        message: "Invalid password",
      });
    }

    // Generate 6-digit OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    user.otp = otp;
    await user.save();

    // Send OTP via WhatsApp service
    await sendWhatsAppOTP(user.phoneNumber, otp);

    // AUDIT LOG: Log OTP request
    try {
      await createAuditLog({
        userId: user._id,
        userName: user.email,
        moduleName: "Auth",
        actionPerformed: "OTP sent to user for login",
        ipAddress: req.ip,
      });
    } catch (err) {
      console.error("Audit log failed for OTP send:", err.message);
    }

    // Success response with flag to trigger frontend OTP screen
    res.status(200).json({
      success: true,
      message: "OTP sent to WhatsApp",
      requiresOTP: true, // CRITICAL: Frontend depends on this flag
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// VERIFY OTP
export const verifyOTP = async (req, res) => {
  try {
    const { email, otp } = req.body;

    // Validate OTP against database record
    const user = await User.findOne({ email });
    if (!user || user.otp !== otp) {
      return res.status(400).json({
        success: false,
        message: "Invalid OTP",
      });
    }

    // Clear OTP after successful verification
    user.otp = null;
    await user.save();

    // Generate JWT Token
    const token = jwt.sign(
      { id: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );

    // AUDIT LOG: Log successful login
    try {
      await createAuditLog({
        userId: user._id,
        userName: user.email,
        moduleName: "Auth",
        actionPerformed: "User logged in via OTP",
        ipAddress: req.ip,
      });
    } catch (err) {
      console.error("Audit log failed for OTP verify:", err.message);
    }

    res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      user: {
        id: user._id,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// RESEND OTP
export const resendOTP = async (req, res) => {
  try {
    const { email } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // Generate New 6-digit OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    user.otp = otp;
    await user.save();

    // Send via WhatsApp
    await sendWhatsAppOTP(user.phoneNumber, otp);

    // AUDIT LOG: Log resend request
    try {
      await createAuditLog({
        userId: user._id,
        userName: user.email,
        moduleName: "Auth",
        actionPerformed: "OTP resent to user",
        ipAddress: req.ip,
      });
    } catch (err) {
      console.error("Audit log failed for Resend OTP:", err.message);
    }

    res.status(200).json({
      success: true,
      message: "A new OTP has been sent to your WhatsApp",
      requiresOTP: true, // Keep consistent with login response
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};