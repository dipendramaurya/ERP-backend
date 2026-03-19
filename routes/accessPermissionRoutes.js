import express from "express";
import {
  getPermissionsByUserId,
  createOrUpdatePermissions,
  deletePermissions,
  getAllPermissions,
  checkModuleAccess
} from "../controllers/accessPermissionController.js";

const router = express.Router();

// GET /api/access-permissions - Get all permissions (admin)
router.get("/", getAllPermissions);

// GET /api/access-permissions/:userId - Get permissions by userId
router.get("/:userId", getPermissionsByUserId);

// POST /api/access-permissions - Create or update permissions
router.post("/", createOrUpdatePermissions);

// POST /api/access-permissions/check - Check module access
router.post("/check", checkModuleAccess);

// DELETE /api/access-permissions/:userId - Delete permissions
router.delete("/:userId", deletePermissions);

export default router;
