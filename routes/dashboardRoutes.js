import express from 'express';
import { protect, authorizePermission } from '../middleware/authMiddleware.js';
import { 
  getDashboardStats, 
  getFeeCollectionData, 
  getMonthlyCollectionData 
} from '../controllers/dashboardController.js';

const router = express.Router();

// Apply authentication middleware to all routes
router.use(protect);

// Get dashboard statistics
router.get('/stats', authorizePermission("Dashboard", "View Dashboard"), getDashboardStats);

// Get fee collection data for pie chart
router.get('/fee-collection', authorizePermission("Dashboard", "View Dashboard"), getFeeCollectionData);

// Get monthly collection trend data
router.get('/monthly-collection', authorizePermission("Dashboard", "View Dashboard"), getMonthlyCollectionData);

export default router;
