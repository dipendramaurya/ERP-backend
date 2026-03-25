import moment from 'moment';
import StudentFeeInstallment from '../models/studentFeeInstallmentModel.js'; 
import Student from '../models/studentModel.js'; 
import { sendEmail, sendEmailWithAttachment } from '../config/brevo.js'; 
import { getFeeReminderTemplate, getReceiptEmailTemplate } from '../config/emailTemplates.js';

const ACCOUNTS_HEAD_EMAIL = process.env.ACCOUNTS_HEAD_EMAIL || "accounts@lbs.com";

/**
 * 1. GET ALL REMINDERS (For Frontend Table)
 * Fetching pending installments with student details
 */
export const getReminders = async (req, res) => {
  try {
    const reminders = await StudentFeeInstallment.find({
      "installments.status": "pending"
    }).populate({
      path: 'student_id',
      select: 'full_name email' 
    }).sort({ updatedAt: -1 });

    let stats = {
      totalReminders: 0,
      scheduledReminders: 0,
      sentReminders: 0,
      cancelledReminders: 0
    };

    const formattedData = reminders.flatMap(doc => {
      
      const studentInfo = doc.student_id ? { 
        _id: doc.student_id._id,
        name: doc.student_id.full_name,
        email: doc.student_id.email 
      } : { name: "Unknown Student", email: "N/A" };

      return doc.installments
        .filter(inst => inst.status === 'pending')
        .map(inst => {
          stats.totalReminders++;
          if (inst.lastReminderSent) stats.sentReminders++;
          else stats.scheduledReminders++;

          return {
            _id: inst._id,
            fee_record_id: doc._id,
            student_id: studentInfo, 
            reminderType: "Fee Due",
            message: `Reminder for installment of amount ₹${inst.amount_due}`,
            scheduledDate: inst.due_date,
            lastReminderSent: inst.lastReminderSent,
            status: inst.lastReminderSent ? "Sent" : "Scheduled",
            amount_due: inst.amount_due
          };
        });
    });

    res.status(200).json({ 
      success: true, 
      data: formattedData,
      stats: stats 
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * 2. AUTOMATED DAILY REMINDERS
 */
export const processDailyReminders = async () => {
  try {
    console.log("⏰ Started: Automated Fee Reminder Check");
    const todayStr = moment().format('YYYY-MM-DD');
    const threeDaysLimit = moment().add(3, 'days').format('YYYY-MM-DD');
    const oneDayLimit = moment().add(1, 'days').format('YYYY-MM-DD');

    const feeRecords = await StudentFeeInstallment.find({
      "installments.status": "pending"
    }).populate('student_id', 'full_name email');

    let sentCount = 0;

    for (const doc of feeRecords) {
      if (!doc.student_id?.email) continue;

      let isModified = false;
      for (const inst of doc.installments) {
        if (inst.status === 'pending') {
          const dueDateFormatted = moment(inst.due_date).format('YYYY-MM-DD');
          let daysRemaining = 0;

          if (dueDateFormatted === threeDaysLimit) daysRemaining = 3;
          else if (dueDateFormatted === oneDayLimit) daysRemaining = 1;

          const alreadySentToday = inst.lastReminderSent && 
                                   moment(inst.lastReminderSent).format('YYYY-MM-DD') === todayStr;

          if (daysRemaining > 0 && !alreadySentToday) {
            const emailBody = getFeeReminderTemplate(
              doc.student_id.full_name, // Use full_name
              inst.amount_due, 
              moment(inst.due_date).format('DD-MM-YYYY'),
              daysRemaining
            );

            await sendEmail(
              doc.student_id.email, 
              `Urgent Fee Reminder: ${doc.student_id.full_name} - ${daysRemaining} Days Left`, 
              emailBody
            );

            inst.lastReminderSent = new Date();
            isModified = true;
            sentCount++;
          }
        }
      }
      if (isModified) await doc.save();
    }
    return { sentCount };
  } catch (error) {
    console.error("❌ CRITICAL ERROR:", error.message);
    throw error;
  }
};

/**
 * 3. SINGLE REMINDER (Manual Button Click)
 */
export const sendSingleReminder = async (req, res) => {
  try {
    const { installment_id, fee_record_id } = req.body;

    if (!installment_id || !fee_record_id) {
      return res.status(400).json({ success: false, message: "Missing required IDs" });
    }

    const doc = await StudentFeeInstallment.findById(fee_record_id).populate('student_id', 'full_name email');
    
    if (!doc) throw new Error("Fee record not found");
    if (!doc.student_id) throw new Error("Student details not found for this record");

    const inst = doc.installments.id(installment_id);
    if (!inst) throw new Error("Installment not found");

    const daysRemaining = moment(inst.due_date).diff(moment(), 'days');

    const emailBody = getFeeReminderTemplate(
      doc.student_id.full_name, // Use full_name
      inst.amount_due,
      moment(inst.due_date).format('DD-MM-YYYY'),
      daysRemaining > 0 ? daysRemaining : 0
    );

    await sendEmail(
      doc.student_id.email,
      `Fee Payment Reminder: ${doc.student_id.full_name}`,
      emailBody
    );

    inst.lastReminderSent = new Date();
    await doc.save();

    res.status(200).json({ success: true, message: "Reminder sent successfully" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * 4. REAL-TIME RECEIPT SENDER
 */
export const sendPaymentReceipt = async (studentData, paymentDetails, pdfBuffer) => {
  try {
    // Note: studentData should contain full_name
    const name = studentData.full_name || studentData.name;
    const email = studentData.email;
    
    const recipients = [email, ACCOUNTS_HEAD_EMAIL].join(',');

    const emailBody = getReceiptEmailTemplate(name, paymentDetails);

    await sendEmailWithAttachment({
      to: recipients,
      subject: `Payment Receipt: ${paymentDetails.receipt_no} - LBS ERP`,
      content: emailBody,
      attachment: {
        content: pdfBuffer, 
        filename: `LBS_Receipt_${paymentDetails.receipt_no}.pdf`,
        type: 'application/pdf'
      }
    });
  } catch (error) {
    console.error("❌ Receipt Mail Error:", error.message);
  }
};