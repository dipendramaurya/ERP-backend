import moment from 'moment';
import mongoose from 'mongoose';
import axios from 'axios'; 
import StudentFeeInstallment from '../models/studentFeeInstallmentModel.js'; 
import Student from '../models/studentModel.js'; 
import PendingPayment from '../models/pendingPaymentModel.js'; 
import { sendEmail, sendEmailWithAttachment } from '../config/brevo.js'; 
import { getFeeReminderTemplate, getReceiptEmailTemplate } from '../config/emailTemplates.js';
import { createAuditLog } from "../services/auditLogService.js"; 

// Initial Config Log
console.log("🛠️ System Config: ACCOUNTS_HEAD_EMAIL is:", process.env.ACCOUNTS_HEAD_EMAIL || "accounts@lbs.com");

const ACCOUNTS_HEAD_EMAIL = process.env.ACCOUNTS_HEAD_EMAIL || "accounts@lbs.com";

const logAction = async (data) => {
  try {
    if (data.userId && !mongoose.Types.ObjectId.isValid(data.userId)) {
        data.userId = new mongoose.Types.ObjectId(); 
    }
    await createAuditLog(data);
  } catch (err) {
    console.error(`❌ Audit Log Failed:`, err.message);
  }
};

/**
 * 1. GET ALL REMINDERS
 */
export const getReminders = async (req, res) => {
  try {
    const { page = 1, limit = 50 } = req.query;

    const reminders = await StudentFeeInstallment.find({
      "installments.status": "pending"
    }).populate({
      path: 'student_id',
      select: 'full_name email phone_number contact' 
    }).sort({ updatedAt: -1 });

    let stats = { totalReminders: 0, scheduledReminders: 0, sentReminders: 0, cancelledReminders: 0 };

    const allFormattedData = reminders.flatMap(doc => {
      const studentInfo = doc.student_id ? { 
        _id: doc.student_id._id,
        name: doc.student_id.full_name,
        email: doc.student_id.email,
        phone: doc.student_id.phone_number || doc.student_id.contact 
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

    const totalItems = allFormattedData.length;
    const startIndex = (parseInt(page) - 1) * parseInt(limit);
    const endIndex = startIndex + parseInt(limit);
    const paginatedData = allFormattedData.slice(startIndex, endIndex);

    await logAction({
      userId: req.user?._id,
      userName: req.user?.name || "Admin",
      moduleName: "REMINDERS",
      actionPerformed: "Fetched all reminders list",
      ipAddress: req.ip,
    });

    res.status(200).json({ 
      success: true, 
      count: paginatedData.length,
      total: totalItems,
      page: parseInt(page),
      pages: Math.ceil(totalItems / parseInt(limit)),
      data: paginatedData, 
      stats: stats 
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * 2. AUTOMATED DAILY REMINDERS (No Link Included)
 */
export const processDailyReminders = async (req) => { 
  try {
    console.log("⏰ --- Starting Automated Fee Reminder Check (No Link) ---");
    const todayStr = moment().startOf('day');
    const reminderDays = [30, 15, 7, 5, 3, 1, 0];

    const feeRecords = await StudentFeeInstallment.find({
      "installments.status": "pending"
    }).populate('student_id', 'full_name email');

    let sentCount = 0;
    let details = [];

    for (const doc of feeRecords) {
      if (!doc.student_id?.email) continue;

      let isModified = false;
      for (const inst of doc.installments) {
        if (inst.status === 'pending') {
          const dueDate = moment(inst.due_date).startOf('day');
          const daysRemaining = dueDate.diff(todayStr, 'days');
          const shouldSendToday = reminderDays.includes(daysRemaining);

          const alreadySentToday = inst.lastReminderSent && 
                                   moment(inst.lastReminderSent).isSame(moment(), 'day');

          if (shouldSendToday && !alreadySentToday) {
            // ✅ Automated mail mein paymentUrl null rahega
            const emailBody = getFeeReminderTemplate(
                doc.student_id.full_name, 
                inst.amount_due, 
                moment(inst.due_date).format('DD-MM-YYYY'), 
                daysRemaining >= 0 ? daysRemaining : 0,
                null 
            );

            await sendEmail(doc.student_id.email, `Urgent Fee Reminder: ${doc.student_id.full_name}`, emailBody, ACCOUNTS_HEAD_EMAIL);

            inst.lastReminderSent = new Date();
            isModified = true;
            sentCount++;
            details.push(doc.student_id.email);
          }
        }
      }
      if (isModified) await doc.save();
    }

    await logAction({
      userId: req?.user?._id,
      userName: req?.user?.name || "System Automation",
      moduleName: "REMINDERS",
      actionPerformed: `Automated reminders sent: ${sentCount}`,
      details: { sentTo: details }
    });

    return { sentCount };
  } catch (error) {
    console.error("❌ CRITICAL ERROR IN AUTOMATION:", error.message);
    throw error;
  }
};

/**
 * 3. SINGLE REMINDER (Manual Button Click - Link based on Checkbox)
 */
export const sendSingleReminder = async (req, res) => {
  try {
    const { installment_id, fee_record_id, includeLink } = req.body;
    const doc = await StudentFeeInstallment.findById(fee_record_id).populate('student_id', 'full_name email phone_number contact');
    
    if (!doc) throw new Error("Fee record not found");
    if (!doc.student_id) throw new Error("Student details not found");

    const inst = doc.installments.id(installment_id);
    if (!inst) throw new Error("Installment not found");

    let paymentUrl = null;
    // ✅ Logic: Agar frontend checkbox checked hai tabhi link banega
    if (includeLink) {
        try {
            const phone = doc.student_id.phone_number || doc.student_id.contact || "9999999999";
            const rzp = await generatePaymentLink(doc.student_id.full_name, phone, doc.student_id.email, inst.amount_due * 100);
            paymentUrl = rzp.short_url;
        } catch (err) {
            console.error("Manual link generation failed:", err.message);
        }
    }

    const daysRemaining = moment(inst.due_date).diff(moment().startOf('day'), 'days');
    const emailBody = getFeeReminderTemplate(
        doc.student_id.full_name, 
        inst.amount_due, 
        moment(inst.due_date).format('DD-MM-YYYY'), 
        daysRemaining > 0 ? daysRemaining : 0,
        paymentUrl 
    );

    await sendEmail(doc.student_id.email, `Fee Payment Reminder: ${doc.student_id.full_name}`, emailBody, ACCOUNTS_HEAD_EMAIL);

    inst.lastReminderSent = new Date();
    await doc.save();

    res.status(200).json({ success: true, message: `Reminder sent to ${doc.student_id.full_name}`, url: paymentUrl });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * 4. REAL-TIME RECEIPT SENDER
 */
export const sendPaymentReceipt = async (studentData, paymentDetails, pdfBuffer) => {
  try {
    const name = studentData.full_name || studentData.name;
    const email = studentData.email;
    const emailBody = getReceiptEmailTemplate(name, paymentDetails);

    await sendEmailWithAttachment({
      to: email, 
      bcc: ACCOUNTS_HEAD_EMAIL, 
      subject: `Payment Receipt: ${paymentDetails.receipt_no} - LBS ERP`,
      content: emailBody,
      attachment: {
        content: pdfBuffer, 
        filename: `LBS_Receipt_${paymentDetails.receipt_no}.pdf`,
        type: 'application/pdf'
      }
    });

    await logAction({
      userId: studentData._id,
      userName: "System (Auto-Mailer)",
      moduleName: "PAYMENTS",
      actionPerformed: `Receipt sent to ${name}`,
    });
  } catch (error) {
    console.error("❌ Receipt Mail Error Log:", error.message);
  }
};

/**
 * 5. HELPER: GENERATE RAZORPAY PAYMENT LINK
 */
async function generatePaymentLink(name, phone, email, amountPaise) {
  const url = "https://api.razorpay.com/v1/payment_links";
  const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString('base64');

  const payload = {
    amount: amountPaise,
    currency: "INR",
    accept_partial: false,
    description: `College Fee Payment - ${name}`,
    customer: { 
      name: name, 
      contact: phone, 
      email: email 
    },
    notify: { 
      sms: false, 
      email: false 
    },
    reminder_enable: true,
    expire_by: Math.floor(Date.now() / 1000) + (7 * 60 * 60),
    callback_url: "https://yourcollege.edu/payment-success",
    callback_method: "get"
  };

  const response = await axios.post(url, payload, {
    headers: {
      "Authorization": "Basic " + auth,
      "Content-Type": "application/json"
    }
  });

  return response.data;
}

/**
 * 6. BULK PAYMENT REMINDERS (Link based on Checkbox)
 */
export const sendBulkPaymentReminders = async (req, res) => {
  try {
    const { studentIds, includeLink } = req.body;
    const report = [];

    if (!studentIds || studentIds.length === 0) {
      return res.status(400).json({ success: false, message: "No students selected" });
    }

    for (const id of studentIds) {
      const pendingItems = await PendingPayment.find({ 
        student_id: id, 
        status: "pending" 
      }).populate('student_id');

      if (!pendingItems || pendingItems.length === 0) {
        report.push({ id, status: 'Skipped', reason: 'No pending records' });
        continue;
      }

      const student = pendingItems[0].student_id;
      const totalAmount = pendingItems.reduce((sum, item) => sum + item.due_amount, 0);

      try {
        const phone = student.phone_number || student.contact || "9999999999";
        const email = student.email;
        
        if (!email) throw new Error("Email missing in DB");

        let paymentUrl = null;
        // ✅ Frontend checkbox par depend karega
        if (includeLink) {
          const rzpResult = await generatePaymentLink(student.full_name, phone, email, totalAmount * 100);
          paymentUrl = rzpResult.short_url; 
        }

        const emailBody = getFeeReminderTemplate(
          student.full_name, 
          totalAmount, 
          moment().format('DD-MM-YYYY'), 
          0, 
          paymentUrl 
        );

        await sendEmail(
          student.email, 
          `Urgent Fee Payment Reminder - ${student.full_name}`, 
          emailBody, 
          ACCOUNTS_HEAD_EMAIL
        );

        report.push({ 
          name: student.full_name, 
          status: includeLink ? 'Link Sent' : 'Template Sent', 
          amount: totalAmount,
          url: paymentUrl
        });

        await PendingPayment.updateMany(
            { student_id: id, status: "pending" },
            { $set: { lastReminderSent: new Date() } }
        );

      } catch (err) {
        report.push({ name: student?.full_name || "Unknown", status: 'Failed', error: err.message });
      }
    }

    await logAction({
      userId: req.user?._id,
      userName: req.user?.name,
      moduleName: "PAYMENTS",
      actionPerformed: `Sent bulk reminders for ${studentIds.length} students`,
    });

    res.status(200).json({ success: true, report });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};