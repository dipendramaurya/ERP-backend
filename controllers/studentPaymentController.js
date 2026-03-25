import StudentPayment from "../models/studentPaymentModel.js";
import StudentFeeInstallment from "../models/studentFeeInstallmentModel.js"; 
import { createAuditLog } from "../services/auditLogService.js";
// Brevo services import
import { sendEmail, sendEmailWithAttachment } from "../config/brevo.js"; 
// PDF Service import
import { generateReceiptBuffer } from "../services/receiptPdf.service.js";

// CREATE PAYMENT
export const createPayment = async (req, res) => {
  try {
    const { student_id, installment_id, amount, payment_date, payment_mode } = req.body;

   // 1. Save the payment record
    const payment = new StudentPayment({
      ...req.body,
      entered_by: req.user._id, 
    });
    const savedPayment = await payment.save();

    // 2. AUTOMATIC LEDGER UPDATE
    if (installment_id) {
      await StudentFeeInstallment.findByIdAndUpdate(
        installment_id,
        { $inc: { amount_paid: amount } }, 
        { new: true }
      );
    }

    // 3. FETCH STUDENT DETAILS FOR EMAIL & PDF
    const fullPaymentInfo = await StudentPayment.findById(savedPayment._id)
      .populate({
        path: "student_id",
        select: "full_name name email admission_no father_name mother_name session course_id",
        populate: { path: "course_id" }
      });

    // 4. AUTO-SEND RECEIPT EMAIL WITH PDF ATTACHMENT
    if (fullPaymentInfo?.student_id?.email) {
      try {
        const studentEmail = fullPaymentInfo.student_id.email;
        const studentName = fullPaymentInfo.student_id.full_name || fullPaymentInfo.student_id.name;

        // --- FIX: STRUCTURE DATA FOR PDF TABLE ---
       // Structuring data for the PDF service's 'fee_receipt_items'
        const receiptDataForPDF = {
          ...fullPaymentInfo._doc,
          receipt_no: fullPaymentInfo.receipt_no || `REC-${savedPayment._id.toString().slice(-6).toUpperCase()}`,
          receipt_date: payment_date,
        // Array of items to populate the table
          fee_receipt_items: [
            {
              fee_head: "Academic Fee", 
              amount: Number(amount)
            }
          ],
          payment_mode: payment_mode,
          remark: req.body.remark || "Paid via Portal"
        };

        // Generate PDF Buffer with structured data
        const pdfBuffer = await generateReceiptBuffer(receiptDataForPDF);

        const attachmentData = {
          to: studentEmail,
          subject: `Payment Receipt - LBS Admissions (#${savedPayment._id.toString().slice(-6)})`,
          content: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; border: 1px solid #eee; padding: 20px;">
              <h2 style="color: #2ecc71;">Payment Successful!</h2>
              <p>Dear ${studentName},</p>
              <p>Thank you for your payment of <b>₹${amount}</b>. We have attached your official fee receipt to this email for your records.</p>
              <div style="background: #f9f9f9; padding: 15px; border-radius: 5px; margin: 15px 0;">
                <p><b>Admission No:</b> ${fullPaymentInfo.student_id.admission_no || 'N/A'}</p>
                <p><b>Amount Paid:</b> ₹${amount}</p>
                <p><b>Transaction ID:</b> PORTAL_${savedPayment._id.toString().slice(-6)}</p>
              </div>
              <p>You can also download this receipt anytime from the Student Portal.</p>
              <hr/>
              <p style="font-size: 11px; color: #888;">LAL BAHADUR SHASTRI INSTITUTE OF MANAGEMENT & DEVELOPMENT STUDIES</p>
            </div>
          `,
          attachment: {
            content: pdfBuffer,
            filename: `Receipt_${fullPaymentInfo.student_id.admission_no || 'Student'}.pdf`
          }
        };

        // Send Email with PDF
        await sendEmailWithAttachment(attachmentData);
        console.log(`PDF Receipt emailed to: ${studentEmail}`);

      } catch (pdfError) {
        console.error("PDF/Email Error:", pdfError.message);
        // Fallback email
        sendEmail(fullPaymentInfo.student_id.email, "Payment Successful", "Your payment was recorded but PDF generation failed.");
      }
    }

    // Audit log
    createAuditLog({
      userId: req.user._id,
      userName: req.user.name || "Admin",
      moduleName: "Student Payment",
      actionPerformed: `Recorded payment of ₹${amount} for student ${student_id} & sent PDF receipt`,
      ipAddress: req.ip,
    }).catch(err => console.error("Audit log failed:", err.message));

    res.status(201).json({
      success: true,
      message: "Payment recorded and PDF receipt sent to email successfully",
      data: savedPayment,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// GET ALL PAYMENTS
export const getPayments = async (req, res) => {
  try {
    const payments = await StudentPayment.find()
      .populate("student_id", "full_name name admission_no email") 
      .populate("fee_structure_id")
      .populate("installment_id")
      .sort({ payment_date: -1 });

    res.status(200).json({
      success: true,
      count: payments.length,
      data: payments,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// GET PAYMENT BY ID
export const getPaymentById = async (req, res) => {
  try {
    const payment = await StudentPayment.findById(req.params.id)
      .populate("student_id", "full_name name admission_no")
      .populate("fee_structure_id")
      .populate("installment_id");

    if (!payment) {
      return res.status(404).json({ success: false, message: "Payment not found" });
    }

    res.status(200).json({ success: true, data: payment });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// UPDATE PAYMENT
export const updatePayment = async (req, res) => {
  try {
    const oldPayment = await StudentPayment.findById(req.params.id);
    if (!oldPayment) {
      return res.status(404).json({ success: false, message: "Payment not found" });
    }

    const updatedPayment = await StudentPayment.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true }
    );

    if (req.body.amount && Number(req.body.amount) !== oldPayment.amount) {
      const diff = Number(req.body.amount) - oldPayment.amount;
      await StudentFeeInstallment.findByIdAndUpdate(oldPayment.installment_id, {
        $inc: { amount_paid: diff },
      });
    }

    res.status(200).json({
      success: true,
      message: "Payment updated and ledger synced successfully",
      data: updatedPayment,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// DELETE PAYMENT
export const deletePayment = async (req, res) => {
  try {
    const payment = await StudentPayment.findById(req.params.id);

    if (!payment) {
      return res.status(404).json({ success: false, message: "Payment not found" });
    }

    if (payment.installment_id) {
      await StudentFeeInstallment.findByIdAndUpdate(payment.installment_id, {
        $inc: { amount_paid: -payment.amount },
      });
    }

    await StudentPayment.findByIdAndDelete(req.params.id);

    res.status(200).json({
      success: true,
      message: "Payment deleted and ledger reversed successfully",
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};