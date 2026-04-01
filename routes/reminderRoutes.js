import express from 'express';
import { protect, authorizePermission } from '../middleware/authMiddleware.js';
import { 
  processDailyReminders, 
  getReminders 
} from '../controllers/reminderController.js';

const router = express.Router();

// ✅ FIX:Pass the controller function directly
//Previously, the controller was called inside a try-catch block, which was incorrect.
router.get('/all', protect, authorizePermission("Reminders", "Send Manual Reminder"), getReminders);

// ✅ FIX:For manual trigger
router.post('/send-auto', protect, authorizePermission("Reminders", "Send Manual Reminder"), async (req, res) => {
  try {
    const result = await processDailyReminders();
    res.status(200).json({ 
      success: true, 
      message: "Automation check completed.",
      sentCount: result?.sentCount || 0 
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

export default router;