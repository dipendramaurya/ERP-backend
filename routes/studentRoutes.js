import express from "express";
import {
  createStudent,
  getStudents,
  getStudentById,
  updateStudent,
  deleteStudent
} from "../controllers/studentController.js";

import { protect } from "../middleware/authMiddleware.js";
import { auditLogMiddleware } from "../middleware/auditLogMiddleware.js";

const router = express.Router();


// CREATE STUDENT
router.post(
  "/",
  protect,
  auditLogMiddleware(
    "Student",
    (req) => `Created student ${req.body.full_name || "Unknown"}`
  ),
  createStudent
);


// GET ALL STUDENTS
router.get(
  "/",
  protect,
  auditLogMiddleware(
    "Student",
    () => "Fetched all students"
  ),
  getStudents
);


// GET STUDENT BY ID
router.get(
  "/:id",
  protect,
  auditLogMiddleware(
    "Student",
    (req) => `Fetched student ${req.params.id}`
  ),
  getStudentById
);


// UPDATE STUDENT
router.put(
  "/:id",
  protect,
  auditLogMiddleware(
    "Student",
    (req) => `Updated student ${req.body.full_name || req.params.id}`
  ),
  updateStudent
);


// DELETE STUDENT
router.delete(
  "/:id",
  protect,
  auditLogMiddleware(
    "Student",
    (req) => `Deleted student ${req.params.id}`
  ),
  deleteStudent
);

export default router;