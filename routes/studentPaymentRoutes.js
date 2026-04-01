import express from "express";

import {
  createPayment,
  getPayments,
  getPaymentById,
  updatePayment,
  deletePayment
} from "../controllers/studentPaymentController.js";

import { protect, authorizePermission } from "../middleware/authMiddleware.js";

const router = express.Router();

// CREATE PAYMENT
router.post("/", protect, authorizePermission("Payments", "Record Payments"), createPayment);

// GET ALL PAYMENTS
router.get("/", protect, authorizePermission("Payments", "Record Payments"), getPayments);

// GET SINGLE PAYMENT
router.get("/:id", protect, authorizePermission("Payments", "Record Payments"), getPaymentById);

// UPDATE PAYMENT
router.put("/:id", protect, authorizePermission("Payments", "Record Payments"), updatePayment);

// DELETE PAYMENT
router.delete("/:id", protect, authorizePermission("Payments", "Delete Payment Record"), deletePayment);

export default router;