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

// Apply authentication middleware to all routes
// router.use(protect);

// POST /api/pending-payments - Create new pending payment
router.post('/', createPendingPayment);

// GET /api/pending-payments/summary - Get pending payments summary
router.get('/summary', getPendingPaymentsSummary);

// GET /api/pending-payments - Get all pending payments
router.get('/', getPendingPayments);

// GET /api/pending-payments/:id - Get pending payment by ID
router.get('/:id', getPendingPaymentById);

// PUT /api/pending-payments/:id - Update pending payment
router.put('/:id', updatePendingPayment);

// DELETE /api/pending-payments/:id - Delete pending payment
router.delete('/:id', deletePendingPayment);

export default router;
