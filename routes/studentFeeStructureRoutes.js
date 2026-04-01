import express from "express";

import {
  createFeeStructure,
  getFeeStructures,
  getFeeStructureById,
  updateFeeStructure,
  deleteFeeStructure
} from "../controllers/studentFeeStructureController.js";

import { protect, authorizePermission } from "../middleware/authMiddleware.js";

const router = express.Router();

// CREATE
router.post("/", protect, authorizePermission("Fee Ledger", "Edit Fee Structure"), createFeeStructure);

// GET ALL
router.get("/", protect, authorizePermission("Fee Ledger", "View Fee Ledger"), getFeeStructures);

// GET SINGLE
router.get("/:id", protect, authorizePermission("Fee Ledger", "View Fee Ledger"), getFeeStructureById);

// UPDATE
router.put("/:id", protect, authorizePermission("Fee Ledger", "Edit Fee Structure"), updateFeeStructure);

// DELETE
router.delete("/:id", protect, authorizePermission("Fee Ledger", "Delete Fee Entry"), deleteFeeStructure);

export default router;