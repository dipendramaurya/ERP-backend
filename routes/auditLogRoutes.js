import express from "express";
import {
  getAuditLogs,
  getAuditLogById,
} from "../controllers/auditLogController.js";
import { protect, authorizePermission } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/", protect, authorizePermission("Audit Logs", "View Audit Logs"), getAuditLogs);
router.get("/:id", protect, authorizePermission("Audit Logs", "View Audit Logs"), getAuditLogById);

export default router;
