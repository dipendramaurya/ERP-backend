import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import morgan from "morgan";

import connectDB from "./config/db.js";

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
import admissionRoutes from "./routes/admissionRoutes.js";
import approvalRoutes from "./routes/approvalRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import pendingPaymentsRoutes from "./routes/pendingPaymentRoutes.js";
import sourceRoutes from "./routes/source.routes.js";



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

// JSON parser
app.use(express.json());

// CORS (for frontend)
app.use(
  cors({
    origin: "http://localhost:5173", // Vite frontend
    credentials: true
  })
);

// API logger
app.use(morgan("dev"));


// =================================
// HEALTH CHECK ROUTE
// =================================

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "LBS Admissions ERP Backend Running 🚀"
  });
});


// =================================
// API ROUTES
// =================================

app.use("/api/auth", authRoutes);
app.use("/api/access-permissions", accessPermissionRoutes);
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