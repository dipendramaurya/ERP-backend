import express from "express";

import {
  createFeeStructure,
  getFeeStructures,
  getFeeStructureById,
  updateFeeStructure,
  deleteFeeStructure
} from "../controllers/studentFeeStructureController.js";

import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

// CREATE
router.post("/", protect, createFeeStructure);

// GET ALL
router.get("/", protect, getFeeStructures);

// GET SINGLE
router.get("/:id", protect, getFeeStructureById);

// UPDATE
router.put("/:id", protect, updateFeeStructure);

// DELETE
router.delete("/:id", protect, deleteFeeStructure);

export default router;