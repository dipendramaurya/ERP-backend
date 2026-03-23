// controllers/authController.js
import User from "../models/userModel.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { sendWhatsAppOTP } from "../services/whatsappService.js";
import { createAuditLog } from "../services/auditLogService.js";

// REGISTER USER
export const registerUser = async (req, res) => {
  try {
    // 1. Added 'name' to req.body destructuring
    const { name, email, password, phoneNumber, role } = req.body;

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

    // 2. Pass 'name' to the User.create method
    const user = await User.create({
      name,
      email,
      password: hashedPassword,
      phoneNumber,
      role,
    });

    // AUDIT LOG: Log successful registration
    try {
      await createAuditLog({
        userId: user._id,
        userName: user.name, // 3. Changed from user.email to user.name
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
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      },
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
        userName: user.name, // 4. Changed from user.email to user.name
        moduleName: "Auth",
        actionPerformed: "OTP sent to user for login",
        ipAddress: req.ip,
      });
    } catch (err) {
      console.error("Audit log failed for OTP send:", err.message);
    }

    res.status(200).json({
      success: true,
      message: "OTP sent to WhatsApp",
      requiresOTP: true,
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

    const user = await User.findOne({ email });
    if (!user || user.otp !== otp) {
      return res.status(400).json({
        success: false,
        message: "Invalid OTP",
      });
    }

    user.otp = null;
    await user.save();

    // 5. Added 'name' and 'role' to JWT payload for better client-side access
    const token = jwt.sign(
      { id: user._id, name: user.name, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );

    // AUDIT LOG: Log successful login
    try {
      await createAuditLog({
        userId: user._id,
        userName: user.name, // 6. Changed from user.email to user.name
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
        name: user.name,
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

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    user.otp = otp;
    await user.save();

    await sendWhatsAppOTP(user.phoneNumber, otp);

    // AUDIT LOG: Log resend request
    try {
      await createAuditLog({
        userId: user._id,
        userName: user.name, // 7. Changed from user.email to user.name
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
      requiresOTP: true,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};