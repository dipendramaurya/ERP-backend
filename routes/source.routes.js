import express from 'express';
import { getAllSources } from '../controllers/sourceController.js';
import { protect, authorizePermission } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/', protect, authorizePermission("Source Attribution", "View Source Attribution"), getAllSources);

export default router;
