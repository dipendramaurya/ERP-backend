import express from 'express';
import { protect, authorizePermission } from '../middleware/authMiddleware.js';
import { 
    getUniqueSources, 
    getSourceCounts, 
    getTopSource, 
    getTopFiveSources, 
    getAllStudentsWithSource, 
    getStudentsBySource,
    // Conflict-specific controllers
    getSourceDifference,
    getConflictCount,
    getConflictAttribution // This will now handle POST logic
} from '../controllers/studentSourceAttribution.controller.js';

const router = express.Router();

router.use(protect);

// --- Standard Attribution Routes ---
router.get('/uniques', authorizePermission("Source Attribution", "View Source Attribution"), getUniqueSources);           // Fetch all unique primary source names
router.get('/counts', authorizePermission("Source Attribution", "View Source Attribution"), getSourceCounts);             // Get distribution count for each source
router.get('/top', authorizePermission("Source Attribution", "View Source Attribution"), getTopSource);                   // Retrieve the single highest-performing source
router.get('/top-five', authorizePermission("Source Attribution", "View Source Attribution"), getTopFiveSources);         // Get the top five sources for analytics
router.get('/students', authorizePermission("Source Attribution", "View Source Attribution"), getAllStudentsWithSource);   // List all students with their attribution data
router.get('/filter/:sourceName', authorizePermission("Source Attribution", "View Source Attribution"), getStudentsBySource); // Filter student records by a specific source

// --- Conflict & Difference Routes ---
// 1. Identify mismatches between Primary and Secondary sources
router.get('/conflicts/difference', authorizePermission("Source Attribution", "View Source Attribution"), getSourceDifference);

// 2. Get the total count of students with source conflicts
router.get('/conflicts/count', authorizePermission("Source Attribution", "View Source Attribution"), getConflictCount);

// Save final primary source after conflict resolution
router.post('/conflicts/attribution', authorizePermission("Source Attribution", "Edit Source Attribution"), getConflictAttribution);

export default router;