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

    const userExists = await User.findOne({ email });
    if (userExists) {
      return res.status(400).json({ success: false, message: "User already exists" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({
      name, email, password: hashedPassword, phoneNumber, role,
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

// LOGIN (SEND OTP)
export const loginUser = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const match = await bcrypt.compare(password, user.password);
    if (!match) {
      return res.status(401).json({ success: false, message: "Invalid password" });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    user.otp = otp;
    await user.save();

    // WhatsApp भेजने में गलती हो सकती है, इसलिए try-catch ज़रूरी है
    try {
      await sendWhatsAppOTP(user.phoneNumber, otp);
    } catch (wsErr) {
      console.error("WhatsApp Service Error:", wsErr.message);
      return res.status(500).json({ success: false, message: "Failed to send OTP to WhatsApp" });
    }

    await logAction({
      userId: user._id,
      userName: user.name,
      moduleName: "Auth",
      actionPerformed: "OTP sent to user for login",
      ipAddress: req.ip,
    });

    res.status(200).json({ success: true, message: "OTP sent to WhatsApp", requiresOTP: true });
  } catch (error) {
    next(error);
  }
};

// VERIFY OTP
export const verifyOTP = async (req, res, next) => {
  try {
    const { email, otp } = req.body;
    const user = await User.findOne({ email });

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

// RESEND OTP
export const resendOTP = async (req, res, next) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email });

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