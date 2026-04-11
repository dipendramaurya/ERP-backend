import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import {
  createPendingPayment,
  getPendingPayments,
  getPendingPaymentById,
  updatePendingPayment,
  deletePendingPayment,
  getPendingPaymentsSummary,
  getPendingPaymentsByStudent,
  // 3. Sabhi records download karne ke liye naya controller function
  getAllPendingPaymentsForDownload 
} from '../controllers/pendingPaymentController.js';

const router = express.Router();

// Sabhi routes ko protect karein
router.use(protect);

/**
 * Zaroori Note: Specific routes (/student, /summary, /download-all) ko 
 * hamesha generic routes (/:id) se upar rakhein.
 */

// 1. Student wise pending payments fetch karne ka route (Payment Entry dropdown ke liye)
router.get('/student/:studentId', getPendingPaymentsByStudent);

// 2. Dashboard cards ke liye summary data
router.get('/summary', getPendingPaymentsSummary);

// 3. PDF Download ke liye bina pagination wala data route
router.get('/download-all', getAllPendingPaymentsForDownload);

// 4. Standard CRUD operations
router.get('/', getPendingPayments); // Isme pagination pehle se hoga
router.post('/', createPendingPayment);

// ID based routes (Hamesha niche rakhein)
router.get('/:id', getPendingPaymentById);
router.put('/:id', updatePendingPayment);
router.delete('/:id', deletePendingPayment);

export default router;