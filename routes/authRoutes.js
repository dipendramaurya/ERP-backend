import express from "express";
import {
  registerUser,
  loginUser,
  verifyOTP,
  resendOTP, // Add this import
} from "../controllers/authController.js";

const router = express.Router();

router.post("/register", registerUser);
router.post("/login", loginUser);
router.post("/verify-otp", verifyOTP);
router.post("/resend-otp", resendOTP); // New route added

export default router;