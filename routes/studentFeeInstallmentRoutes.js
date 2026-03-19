import express from "express";

import {
  createInstallments,
  getInstallments,
  getInstallmentById,
  updateInstallments,
  deleteInstallments
} from "../controllers/studentFeeInstallmentController.js";

import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

// CREATE INSTALLMENT
router.post("/", protect, createInstallments);

// GET ALL INSTALLMENTS
router.get("/", protect, getInstallments);

// GET INSTALLMENT BY ID
router.get("/:id", protect, getInstallmentById);

// UPDATE INSTALLMENT
router.put("/:id", protect, updateInstallments);

// DELETE INSTALLMENT
router.delete("/:id", protect, deleteInstallments);

export default router;