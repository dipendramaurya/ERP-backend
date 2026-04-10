import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import {
  createPendingPayment,
  getPendingPayments,
  getPendingPaymentById,
  updatePendingPayment,
  deletePendingPayment,
  getPendingPaymentsSummary
} from '../controllers/pendingPaymentController.js';

const router = express.Router();

/**
 * 🔹 CRITICAL: Authentication Middleware enable kar diya hai.
 * Iske bina Audit Logs mein User ID nahi jayegi aur error aayega.
 */
router.use(protect);

// 1. GET /api/pending-payments/summary - Get pending payments summary
// (Ise upar rakhna zaroori hai takki ye /:id se clash na kare)
router.get('/summary', getPendingPaymentsSummary);

// 2. GET /api/pending-payments - Get all pending payments (with filtering & pagination)
router.get('/', getPendingPayments);

// 3. POST /api/pending-payments - Create new pending payment
router.post('/', createPendingPayment);

// 4. GET /api/pending-payments/:id - Get pending payment by ID
router.get('/:id', getPendingPaymentById);

// 5. PUT /api/pending-payments/:id - Update pending payment
router.put('/:id', updatePendingPayment);

// 6. DELETE /api/pending-payments/:id - Delete pending payment
router.delete('/:id', deletePendingPayment);

export default router;