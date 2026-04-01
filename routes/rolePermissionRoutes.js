import express from "express";
import {
  getRolePermissions,
  updateRolePermissions
} from "../controllers/roleController.js";

const router = express.Router();

// GET /api/role-permissions - Fetch all role permission templates
router.get("/", getRolePermissions);

// POST /api/role-permissions - Create or update a role permission template
router.post("/", updateRolePermissions);

export default router;
