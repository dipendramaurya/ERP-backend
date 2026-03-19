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

import { protect } from "../middleware/authMiddleware.js";
import { auditLogMiddleware } from "../middleware/auditLogMiddleware.js";

const router = express.Router();

// CREATE RECEIPT WITH AUDIT LOG
router.post(
  "/",
  protect,
  auditLogMiddleware("Fee Module", (req, res) => {
    return `Created fee receipt for student ${req.body.student_id}`;
  }),
  createReceipt
);

// GET ALL RECEIPTS
router.get("/", protect, getAllReceipts);

// DOWNLOAD RECEIPT PDF
router.get("/download/:id", protect, downloadReceiptPDF);

// GET RECEIPT BY ID
router.get("/:id", protect, getReceiptById);

// REPRINT RECEIPT
router.post("/reprint/:id", protect, auditLogMiddleware("Fee Module", (req, res) => {
  return `Reprinted fee receipt ${req.params.id}`;
}), reprintReceipt);

// REQUEST CORRECTION
router.post("/correction/:id", protect, auditLogMiddleware("Fee Module", (req, res) => {
  return `Requested correction on receipt ${req.params.id}`;
}), requestCorrection);

// CANCEL RECEIPT
router.post("/cancel/:id", protect, auditLogMiddleware("Fee Module", (req, res) => {
  return `Cancelled fee receipt ${req.params.id}`;
}), cancelReceipt);

export default router;