import moment from 'moment';
import mongoose from 'mongoose';
import StudentFeeInstallment from '../models/studentFeeInstallmentModel.js'; 
import Student from '../models/studentModel.js'; 
import { sendEmail, sendEmailWithAttachment } from '../config/brevo.js'; 
import { getFeeReminderTemplate, getReceiptEmailTemplate } from '../config/emailTemplates.js';
import { createAuditLog } from "../services/auditLogService.js"; 

// Initial Config Log
console.log("🛠️  System Config: ACCOUNTS_HEAD_EMAIL is:", process.env.ACCOUNTS_HEAD_EMAIL || "accounts@lbs.com");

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
    const reminders = await StudentFeeInstallment.find({
      "installments.status": "pending"
    }).populate({
      path: 'student_id',
      select: 'full_name email' 
    }).sort({ updatedAt: -1 });

    let stats = { totalReminders: 0, scheduledReminders: 0, sentReminders: 0, cancelledReminders: 0 };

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

    res.status(200).json({ success: true, data: formattedData, stats: stats });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * 2. AUTOMATED DAILY REMINDERS
 */
export const processDailyReminders = async (req) => { 
  try {
    console.log("⏰ --- Starting Automated Fee Reminder Check ---");
    const todayStr = moment().startOf('day');
    const reminderDays = [30, 15, 7, 5, 3, 1];

    const feeRecords = await StudentFeeInstallment.find({
      "installments.status": "pending"
    }).populate('student_id', 'full_name email');

    console.log(`🔍 Total Pending Fee Records Found: ${feeRecords.length}`);

    let sentCount = 0;
    let details = [];

    for (const doc of feeRecords) {
      if (!doc.student_id?.email) {
          console.log(`⚠️  Skipping Record ${doc._id}: No student email found.`);
          continue;
      }

      let isModified = false;
      for (const inst of doc.installments) {
        if (inst.status === 'pending') {
          const dueDate = moment(inst.due_date).startOf('day');
          const daysRemaining = dueDate.diff(todayStr, 'days');
          const shouldSendToday = reminderDays.includes(daysRemaining);

          const alreadySentToday = inst.lastReminderSent && 
                                   moment(inst.lastReminderSent).isSame(moment(), 'day');

          if (shouldSendToday && !alreadySentToday) {
            console.log(`🎯 TARGET MATCH: Student [${doc.student_id.full_name}] | Email: [${doc.student_id.email}] | Days Left: ${daysRemaining}`);

            const emailBody = getFeeReminderTemplate(
              doc.student_id.full_name,
              inst.amount_due, 
              moment(inst.due_date).format('DD-MM-YYYY'),
              daysRemaining
            );

            // Using BCC to keep privacy
            await sendEmail(
              doc.student_id.email, 
              `Urgent Fee Reminder: ${doc.student_id.full_name} - ${daysRemaining} Days Left`, 
              emailBody,
              ACCOUNTS_HEAD_EMAIL 
            );

            console.log(`✅ Mail Sent Successfully to: ${doc.student_id.email}`);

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
      moduleName: "Reminders",
      actionPerformed: `Automated reminders sent: ${sentCount}`,
      details: { sentTo: details }
    });

    console.log(`🏁 Finished: ${sentCount} reminders triggered.`);
    return { sentCount };
  } catch (error) {
    console.error("❌ CRITICAL ERROR IN AUTOMATION:", error.message);
    throw error;
  }
};

/**
 * 3. SINGLE REMINDER (Manual Button Click)
 */
export const sendSingleReminder = async (req, res) => {
  try {
    const { installment_id, fee_record_id } = req.body;

    console.log("🖱️  --- Manual Reminder Triggered ---");
    console.log(`📥 Request Data -> Fee Record ID: ${fee_record_id} | Installment ID: ${installment_id}`);

    const doc = await StudentFeeInstallment.findById(fee_record_id).populate('student_id', 'full_name email');
    
    if (!doc) {
        console.error("❌ Error: Fee Record Not Found in DB");
        throw new Error("Fee record not found");
    }
    if (!doc.student_id) {
        console.error(`❌ Error: Student Mapping Missing for Record ${fee_record_id}`);
        throw new Error("Student details not found for this record");
    }

    console.log(`👤 DB Result -> Selected Student: ${doc.student_id.full_name} | Email: ${doc.student_id.email}`);

    const inst = doc.installments.id(installment_id);
    if (!inst) throw new Error("Installment not found");

    const daysRemaining = moment(inst.due_date).diff(moment().startOf('day'), 'days');
    const emailBody = getFeeReminderTemplate(doc.student_id.full_name, inst.amount_due, moment(inst.due_date).format('DD-MM-YYYY'), daysRemaining > 0 ? daysRemaining : 0);

    // Sending with BCC for Admin
    await sendEmail(
      doc.student_id.email,
      `Fee Payment Reminder: ${doc.student_id.full_name}`,
      emailBody,
      ACCOUNTS_HEAD_EMAIL
    );

    console.log(`🚀 Manual Mail Dispatched to: ${doc.student_id.email}`);

    inst.lastReminderSent = new Date();
    await doc.save();

    await logAction({
      userId: req.user?._id,
      userName: req.user?.name,
      moduleName: "Reminders",
      actionPerformed: `Manual reminder sent to ${doc.student_id.full_name}`,
      details: { email: doc.student_id.email }
    });

    res.status(200).json({ success: true, message: `Reminder sent to ${doc.student_id.full_name}` });
  } catch (error) {
    console.error("❌ Manual Reminder Error:", error.message);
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
    
    console.log(`🧾 --- Receipt Process Started ---`);
    console.log(`👤 Student: ${name} | Target Email: ${email}`);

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

    console.log(`✅ Receipt sent successfully to ${email}`);

    await logAction({
      userId: studentData._id,
      userName: "System (Auto-Mailer)",
      moduleName: "Payments",
      actionPerformed: `Receipt sent to ${name}`,
    });

  } catch (error) {
    console.error("❌ Receipt Mail Error Log:", error.message);
  }
};