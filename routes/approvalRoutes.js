import express from 'express';
import { 
    createApprovalRequest, 
    getAllApprovals,
    verifyAndExecuteApproval // Added this function to handle final OTP verification and action execution
} from '../controllers/approvalController.js';
import { protect, authorizeRoles, authorizePermission } from '../middleware/authMiddleware.js';

const router = express.Router();

/**
 * Main Approval Routes
 * GET: Fetch all approval requests (Restricted to Admin/Director)
 * POST: Create a new approval request (Triggers OTP via Brevo)
 */
router.route('/')
    // Only Director and Admin roles are authorized to view the complete list of requests
    .get(protect, authorizeRoles('Director', 'Admin'), getAllApprovals)
    
    // Any authenticated user can initiate a request, which sends an OTP to their email
    .post(protect, createApprovalRequest);

/**
 * OTP Verification & Action Execution Route
 * This endpoint is triggered when the user submits the OTP from the security modal
 */
router.post('/verify', protect, authorizePermission("Approvals", "Final OTP Approval"), verifyAndExecuteApproval);

export default router;