import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import morgan from "morgan";
import cron from "node-cron";

import connectDB from "./config/db.js";

// Existing Routes
import studentRoutes from "./routes/studentRoutes.js";
import studentFeeStructureRoutes from "./routes/studentFeeStructureRoutes.js";
import studentFeeInstallmentRoutes from "./routes/studentFeeInstallmentRoutes.js";
import studentPaymentRoutes from "./routes/studentPaymentRoutes.js";
import attributionRoutes from "./routes/studentSourceAttribution.routes.js";
import feeReceiptRoutes from "./routes/feeReceipt.routes.js";
import courseRoutes from "./routes/courseRoutes.js";
import auditLogRoutes from "./routes/auditLogRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import accessPermissionRoutes from "./routes/accessPermissionRoutes.js";
import rolePermissionRoutes from "./routes/rolePermissionRoutes.js";
import admissionRoutes from "./routes/admissionRoutes.js";
import approvalRoutes from "./routes/approvalRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import pendingPaymentsRoutes from "./routes/pendingPaymentRoutes.js";
import sourceRoutes from "./routes/source.routes.js";

// Reminder Routes & Controller Logic
import reminderRoutes from "./routes/reminderRoutes.js"; 
import { processDailyReminders } from "./controllers/reminderController.js";

// =================================
// ENV CONFIG
// =================================
dotenv.config();

// =================================
// APP INIT
// =================================
const app = express();

// =================================
// DATABASE CONNECTION
// =================================
connectDB();

// =================================
// GLOBAL MIDDLEWARES
// =================================
app.use(express.json());
app.use(
  cors({
    origin: [
      process.env.FRONTEND_URL || "http://localhost:5173",
      "http://localhost:5174",
      "https://erp-frontend-1-five.vercel.app",
    ],
    credentials: true
  })
);
app.use(morgan("dev"));

// =================================
// AUTOMATION (CRON JOBS)
// =================================
/**
 * CRON Syntax: "minute hour day-of-month month day-of-week"
 * "0 11 * * *" means:
 * - 0: At minute 0
 * - 11: At 11:00 AM (24-hour format)
 * - Timezone: Asia/Kolkata (Covers Lucknow/India)
 */
cron.schedule("0 11 * * *", async () => {
  try {
    console.log("⏰ [SYSTEM]: Started Automated Fee Reminders for 11:00 AM IST...");
    const result = await processDailyReminders();
    console.log(`✅ [SYSTEM]: Reminders sent successfully! Count: ${result?.sentCount || 0}`);
  } catch (error) {
    console.error("❌ [SYSTEM ERROR]: Automated reminder job failed:", error.message);
  }
}, {
  scheduled: true,
  timezone: "Asia/Kolkata" 
});

// =================================
// HEALTH CHECK ROUTE
// =================================
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "LBS Admissions ERP Backend Running 🚀",
    serverTime: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
  });
});

// =================================
// API ROUTES
// =================================
app.use("/api/auth", authRoutes);
app.use("/api/access-permissions", accessPermissionRoutes);
app.use("/api/role-permissions", rolePermissionRoutes);
app.use("/api/admissions", admissionRoutes);
app.use("/api/students", studentRoutes);
app.use("/api/student-fee-structures", studentFeeStructureRoutes);
app.use("/api/student-fee-installments", studentFeeInstallmentRoutes);
app.use("/api/student-payments", studentPaymentRoutes);
app.use("/api/student-attribution", attributionRoutes);
app.use("/api/fee-receipts", feeReceiptRoutes);
app.use("/api/courses", courseRoutes);
app.use("/api/audit-logs", auditLogRoutes);
app.use("/api/approvals", approvalRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/reminders", reminderRoutes);
app.use("/api/users", userRoutes);
app.use("/api/pending-payments", pendingPaymentsRoutes);
app.use("/api/sources", sourceRoutes);


// =================================
// 404 HANDLER
// =================================
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "API route not found"
  });
});

// =================================
// GLOBAL ERROR HANDLER
// =================================
app.use((err, req, res, next) => {
  console.error("Server Error:", err);
  res.status(500).json({
    success: false,
    message: err.message || "Internal Server Error"
  });
});

// =================================
// SERVER START
// =================================
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  
});