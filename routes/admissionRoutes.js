import express from "express";
import {
  createStudentAdmission,
  getAdmissionStats
} from "../controllers/admissionController.js";

const router = express.Router();

// POST /api/admissions - Create new student admission
router.post("/", createStudentAdmission);

// GET /api/admissions/stats - Get admission statistics
router.get("/stats", getAdmissionStats);

export default router;
