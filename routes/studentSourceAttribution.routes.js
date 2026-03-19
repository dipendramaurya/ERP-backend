import express from 'express';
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

// --- Standard Attribution Routes ---
router.get('/uniques', getUniqueSources);           // Fetch all unique primary source names
router.get('/counts', getSourceCounts);             // Get distribution count for each source
router.get('/top', getTopSource);                   // Retrieve the single highest-performing source
router.get('/top-five', getTopFiveSources);         // Get the top five sources for analytics
router.get('/students', getAllStudentsWithSource);   // List all students with their attribution data
router.get('/filter/:sourceName', getStudentsBySource); // Filter student records by a specific source

// --- Conflict & Difference Routes ---
// 1. Identify mismatches between Primary and Secondary sources
router.get('/conflicts/difference', getSourceDifference);

// 2. Get the total count of students with source conflicts
router.get('/conflicts/count', getConflictCount);

// 3. Generate detailed conflict report based on filter criteria
// Changed from GET to POST to support complex filtering in the request body
router.post('/conflicts/attribution', getConflictAttribution);

export default router;