import express from "express";
import {
  createReceipt,
  getAllReceipts,
  getReceiptById,
  reprintReceipt,
  requestCorrection,
  cancelReceipt,
  downloadReceiptPDF
} from "../controllers/feeReceipt.controller.js";

import { protect, authorizePermission } from "../middleware/authMiddleware.js";

const router = express.Router();

// CREATE RECEIPT
// Middleware hata diya gaya hai kyunki controller manual logging handle kar raha hai
router.post(
  "/",
  protect,
  authorizePermission("Payments", "Issue Fee Receipt"),
  createReceipt
);

// GET ALL RECEIPTS
router.get("/", protect, authorizePermission("Payments", "Record Payments"), getAllReceipts);

// DOWNLOAD RECEIPT PDF
router.get("/download/:id", protect, authorizePermission("Payments", "Reprint Receipt"), downloadReceiptPDF);

// GET RECEIPT BY ID
router.get("/:id", protect, authorizePermission("Payments", "Record Payments"), getReceiptById);

// REPRINT RECEIPT
router.post(
  "/reprint/:id",
  protect,
  authorizePermission("Payments", "Reprint Receipt"),
  reprintReceipt
);

// REQUEST CORRECTION
router.post(
  "/correction/:id",
  protect,
  authorizePermission("Pending Payments", "Request Receipt Correction"),
  requestCorrection
);

// CANCEL RECEIPT
router.post(
  "/cancel/:id",
  protect,
  authorizePermission("Payments", "Delete Payment Record"),
  cancelReceipt
);

export default router;