import express from 'express';
import { protect, authorizePermission } from '../middleware/authMiddleware.js';
import { 
  processDailyReminders, 
  getReminders,
  sendBulkPaymentReminders // 👈 Naya controller import kiya
} from '../controllers/reminderController.js';

const router = express.Router();

// --- Existing Routes ---

// ✅ Sabhi reminders fetch karne ke liye
router.get('/all', protect, authorizePermission("Reminders", "Send Manual Reminder"), getReminders);

// ✅ Daily automation trigger (Auto-check)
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

// --- New Features (Pending Payments Logic) ---

// ✅ Pending Payments table se selected students ko reminder/link bhejne ke liye
// Route: POST /api/reminders/send-bulk-payments
router.post(
  '/send-bulk-payments', 
  protect, 
  authorizePermission("Reminders", "Send Manual Reminder"), 
  sendBulkPaymentReminders
);

export default router;