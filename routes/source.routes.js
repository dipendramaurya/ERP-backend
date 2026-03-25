import express from 'express';
import { getAllSources } from '../controllers/sourceController.js';

const router = express.Router();

router.get('/', getAllSources);

export default router;
