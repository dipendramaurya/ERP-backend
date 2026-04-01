import express from "express";
import {
  createStudent,
  getStudents,
  getStudentById,
  updateStudent,
  deleteStudent
} from "../controllers/studentController.js";

import { protect, authorizePermission } from "../middleware/authMiddleware.js";
import { auditLogMiddleware } from "../middleware/auditLogMiddleware.js";

const router = express.Router();


// CREATE STUDENT
router.post(
  "/",
  protect,
  authorizePermission("Students", "Edit Student Details"),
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
  authorizePermission("Students", "View Student Mobile"),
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
  authorizePermission("Students", "View Student Mobile"),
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
  authorizePermission("Students", "Edit Student Details"),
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
  authorizePermission("Students", "Delete Student"),
  auditLogMiddleware(
    "Student",
    (req) => `Deleted student ${req.params.id}`
  ),
  deleteStudent
);

export default router;