import express from "express";

import {
  createPayment,
  getPayments,
  getPaymentById,
  updatePayment,
  deletePayment
} from "../controllers/studentPaymentController.js";

import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

// CREATE PAYMENT
router.post("/", protect, createPayment);

// GET ALL PAYMENTS
router.get("/", protect, getPayments);

// GET SINGLE PAYMENT
router.get("/:id", protect, getPaymentById);

// UPDATE PAYMENT
router.put("/:id", protect, updatePayment);

// DELETE PAYMENT
router.delete("/:id", protect, deletePayment);

export default router;