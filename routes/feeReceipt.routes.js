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
import { auditLogMiddleware } from "../middleware/auditLogMiddleware.js";

const router = express.Router();

// CREATE RECEIPT WITH AUDIT LOG
router.post(
  "/",
  protect,
  authorizePermission("Payments", "Issue Fee Receipt"),
  auditLogMiddleware("Fee Module", (req, res) => {
    return `Created fee receipt for student ${req.body.student_id}`;
  }),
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
  auditLogMiddleware("Fee Module", (req, res) => {
    return `Reprinted fee receipt ${req.params.id}`;
  }),
  reprintReceipt
);

// REQUEST CORRECTION
router.post(
  "/correction/:id",
  protect,
  authorizePermission("Pending Payments", "Request Receipt Correction"),
  auditLogMiddleware("Fee Module", (req, res) => {
    return `Requested correction on receipt ${req.params.id}`;
  }),
  requestCorrection
);

// CANCEL RECEIPT
router.post(
  "/cancel/:id",
  protect,
  authorizePermission("Payments", "Delete Payment Record"),
  auditLogMiddleware("Fee Module", (req, res) => {
    return `Cancelled fee receipt ${req.params.id}`;
  }),
  cancelReceipt
);

export default router;