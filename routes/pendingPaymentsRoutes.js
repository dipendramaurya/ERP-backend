import express from "express";
import { protect, authorizePermission } from "../middleware/authMiddleware.js";
import {
  getPendingPayments,
  getPendingPaymentsSummary
} from "../controllers/pendingPaymentsController.js";

const router = express.Router();

// Apply authentication middleware to all routes
router.use(protect);

// GET /api/pending-payments - Get all pending payments
router.get("/", authorizePermission("Pending Payments", "View Dues Reports"), getPendingPayments);

// GET /api/pending-payments/summary - Get pending payments summary statistics
router.get("/summary", authorizePermission("Pending Payments", "View Dues Reports"), getPendingPaymentsSummary);

export default router;
