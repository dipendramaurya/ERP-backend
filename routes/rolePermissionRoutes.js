import express from "express";
import {
  getRolePermissions,
  updateRolePermissions
} from "../controllers/roleController.js";
import { protect } from "../middleware/authMiddleware.js"; 

const router = express.Router();


router.use(protect); 

// GET /api/role-permissions
router.get("/", getRolePermissions);

// POST /api/role-permissions
router.post("/", updateRolePermissions);

export default router;