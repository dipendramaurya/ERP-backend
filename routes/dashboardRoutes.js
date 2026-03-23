import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { 
  getDashboardStats, 
  getFeeCollectionData, 
  getMonthlyCollectionData 
} from '../controllers/dashboardController.js';

const router = express.Router();

// Apply authentication middleware to all routes
router.use(protect);

// Get dashboard statistics
router.get('/stats', getDashboardStats);

// Get fee collection data for pie chart
router.get('/fee-collection', getFeeCollectionData);

// Get monthly collection trend data
router.get('/monthly-collection', getMonthlyCollectionData);

export default router;
