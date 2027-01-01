import StudentPayment from "../models/studentPaymentModel.js";
import StudentFeeInstallment from "../models/studentFeeInstallmentModel.js"; 
import PendingPayment from "../models/pendingPaymentModel.js";
import Student from "../models/studentModel.js"; // Student model import kiya
import mongoose from "mongoose";
import { createAuditLog } from "../services/auditLogService.js";
// Brevo services import
import { sendEmail, sendEmailWithAttachment } from "../config/brevo.js"; 
// PDF Service import
import { generateReceiptBuffer } from "../services/receiptPdf.service.js";

// CREATE PAYMENT
export const createPayment = async (req, res) => {
  try {
    const { student_id, installment_id, amount, pending_payment_id, payment_date, payment_mode, bank_name, transaction_reference, remarks } = req.body;
    
    console.log('=== PAYMENT CREATION DEBUG ===');
    console.log('Request body:', { student_id, installment_id, amount, pending_payment_id });
    console.log('User:', req.user);

    // --- NEW: Fetch Student Name for Professional Audit Logs ---
    const studentDoc = await Student.findById(student_id);
    const studentNameForLog = studentDoc ? studentDoc.full_name : student_id;

    let savedPayment; 
    let isUniformPaymentFlag = false; 

    // Check if this is from new pending payment system
    if (pending_payment_id) {
      console.log('Processing pending payment system...');
      
      const pendingPayment = await PendingPayment.findById(pending_payment_id);
      
      if (!pendingPayment) {
        return res.status(404).json({
          success: false,
          message: "Pending payment not found"
        });
      }
      
      const remainingAmount = pendingPayment.due_amount - amount;
      
      let newStatus = pendingPayment.status;
      if (remainingAmount <= 0) {
        newStatus = 'paid';
      } else if (remainingAmount < pendingPayment.due_amount) {
        newStatus = 'partial';
      }
      
      await PendingPayment.findByIdAndUpdate(
        pending_payment_id,
        {
          due_amount: Math.max(0, remainingAmount),
          status: newStatus,
          updated_at: new Date()
        },
        { returnDocument: 'after' } // Updated from 'new: true' for deprecation warning
      );
      
      const payment = new StudentPayment({
        student_id,
        amount,
        payment_date: payment_date || new Date(),
        payment_mode: payment_mode || 'cash',
        bank_name: bank_name || '',
        transaction_reference: transaction_reference || '',
        remarks: remarks || '',
        entered_by: req.user._id,
        pending_payment_id: pending_payment_id
      });
      
      savedPayment = await payment.save();
      console.log('Payment saved (Pending System):', savedPayment);

      createAuditLog({
        userId: req.user._id,
        userName: req.user.name || "Admin",
        moduleName: "Payment",
        actionPerformed: `Recorded payment of ₹${amount} for student ${studentNameForLog} (Pending Payment ID: ${pending_payment_id})`,
        ipAddress: req.ip,
      }).catch(err => console.error("Audit log failed:", err.message));
    } 

    // Check if this is a uniform fees payment
    else if (installment_id && installment_id.startsWith('uniform_')) {
      isUniformPaymentFlag = true;
      console.log('Processing uniform fees payment...');
      
      const StudentFeeStructure = (await import("../models/studentFeeStructureModel.js")).default;
      const feeStructure = await StudentFeeStructure.findOne({ student_id });
      
      if (feeStructure) {
        await StudentFeeStructure.findByIdAndUpdate(
          feeStructure._id,
          { isUniformFeesPaid: true },
          { returnDocument: 'after' }
        );
        
        const payment = new StudentPayment({
          student_id,
          amount,
          entered_by: req.user._id,
          payment_date: new Date(),
        });
        
        savedPayment = await payment.save();
        
        createAuditLog({
          userId: req.user._id,
          userName: req.user.name || "Admin",
          moduleName: "Payment",
          actionPerformed: `Recorded uniform fees payment of ₹${amount} for student ${studentNameForLog}`,
          ipAddress: req.ip,
        }).catch(err => console.error("Audit log failed:", err.message));
      } else {
        return res.status(404).json({ success: false, message: "Student fee structure not found" });
      }
    } 

    // Handle regular installment payment
    else {
      console.log('Processing regular installment payment...');
      const payment = new StudentPayment({
        ...req.body,
        entered_by: req.user._id, 
      });
      savedPayment = await payment.save();

      if (installment_id) {
        const installmentDoc = await StudentFeeInstallment.findOne({ 'installments._id': installment_id });
        if (installmentDoc) {
          const installment = installmentDoc.installments.id(installment_id);
          if (installment) {
            const newAmountPaid = installment.amount_paid + amount;
            const newBalanceAmount = installment.amount_due - newAmountPaid;
            let newStatus = newBalanceAmount <= 0 ? 'paid' : (newAmountPaid > 0 ? 'partial' : installment.status);

            await StudentFeeInstallment.findOneAndUpdate(
              { 'installments._id': installment_id },
              { 
                $set: {
                  'installments.$.amount_paid': newAmountPaid,
                  'installments.$.balance_amount': newBalanceAmount,
                  'installments.$.status': newStatus
                }
              },
              { returnDocument: 'after' }
            );
          }
        }
      }

      createAuditLog({
        userId: req.user._id,
        userName: req.user.name || "Admin",
        moduleName: "Payment",
        actionPerformed: `Recorded payment of ₹${amount} for student ${studentNameForLog}`,
        ipAddress: req.ip,
      }).catch(err => console.error("Audit log failed:", err.message));
    }

    // ============================================================
    // AUTO-SEND RECEIPT EMAIL WITH PDF ATTACHMENT (PROFESSIONAL BCC)
    // ============================================================
    if (savedPayment) {
      try {
        const fullPaymentInfo = await StudentPayment.findById(savedPayment._id)
          .populate({
            path: "student_id",
            select: "full_name name email admission_no session course_id father_name mother_name",
            populate: { path: "course_id" }
          });

        if (fullPaymentInfo?.student_id?.email) {
          const studentEmail = fullPaymentInfo.student_id.email;
          const studentName = fullPaymentInfo.student_id.full_name || fullPaymentInfo.student_id.name;

          // --- FIXED BCC LOGIC ---
          const ACCOUNTS_HEAD_EMAIL = process.env.ACCOUNTS_HEAD_EMAIL || "accounts@lbs.com";
          console.log(`🧾 Sending Professional Receipt to Student: ${studentEmail}`);
          // -----------------------

          const receiptDataForPDF = {
            ...fullPaymentInfo._doc,
            receipt_no: `REC-${savedPayment._id.toString().slice(-6).toUpperCase()}`,
            receipt_date: payment_date || new Date(),
            fee_receipt_items: [
              {
                fee_head: isUniformPaymentFlag ? "Uniform Fee" : "Academic Fee", 
                amount: Number(amount)
              }
            ],
            payment_mode: payment_mode || 'cash',
            remark: remarks || "Paid via Portal"
          };

          const pdfBuffer = await generateReceiptBuffer(receiptDataForPDF);

          // Using BCC ensures student doesn't see Accounts Head email
          await sendEmailWithAttachment({
            to: studentEmail,           // Visible to student
            bcc: ACCOUNTS_HEAD_EMAIL,   // Hidden copy for Accounts Head
            subject: `Payment Receipt - LBS Admissions (#${savedPayment._id.toString().slice(-6)})`,
            content: `
              <div style="font-family: Arial, sans-serif; max-width: 600px; padding: 20px; border: 1px solid #eee;">
                <h2 style="color: #2ecc71;">Payment Successful!</h2>
                <p>Dear ${studentName},</p>3
                <p>Thank you for your payment of <b>₹${amount}</b>. Your official receipt is attached below.</p>
                <hr/>
                <p style="font-size: 11px; color: #888;">LAL BAHADUR SHASTRI INSTITUTE OF MANAGEMENT & DEVELOPMENT STUDIES</p>
              </div>
            `,
            attachment: {
              content: pdfBuffer,
              filename: `Receipt_${fullPaymentInfo.student_id.admission_no || 'Student'}.pdf`
            }
          });
          console.log(`✅ Receipt successfully sent (BCC Mode Active)`);
        }
      } catch (automationError) {
        console.error("Automation Error (PDF/Email):", automationError.message);
      }

      return res.status(201).json({
        success: true,
        message: "Payment recorded and receipt sent successfully",
        data: savedPayment
      });
    }

  } catch (error) {
    console.error('Payment creation error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// --- NEW FUNCTION: GET PENDING PAYMENTS BY STUDENT ID ---
export const getPendingPaymentsByStudent = async (req, res) => {
  try {
    const { studentId } = req.params;

    if (!studentId) {
      return res.status(400).json({ success: false, message: "Student ID is required" });
    }

    // Fetching only those payments that are not fully paid
    const pendingList = await PendingPayment.find({
      student_id: studentId,
      status: { $in: ['pending', 'partial'] }
    }).sort({ due_date: 1 });

    res.status(200).json({
      success: true,
      data: pendingList
    });
  } catch (error) {
    console.error("Error fetching student pending payments:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// GET ALL PAYMENTS (Updated with Pagination)
export const getPayments = async (req, res) => {
  try {
    const { 
      search, 
      course, 
      session, 
      currentYear, 
      currentSem,
      page = 1,
      limit = 50 
    } = req.query;

    console.log('=== PAYMENT FILTER DEBUG ===');

    let pipeline = [];
    
    // 1. Lookup student data
    pipeline.push({
      $lookup: {
        from: 'students',
        localField: 'student_id',
        foreignField: '_id',
        as: 'studentData'
      }
    });

    // 2. Setup match conditions
    let matchConditions = {};
    if (search && search.trim()) {
      matchConditions['studentData.full_name'] = { $regex: search.trim(), $options: 'i' };
    }
    
    if (course && course !== 'all' && mongoose.Types.ObjectId.isValid(course)) {
      matchConditions['studentData.course_id'] = new mongoose.Types.ObjectId(course);
    }
    
    if (session && session !== 'all') {
      matchConditions['studentData.session'] = session;
    }
    
    if (currentYear && currentYear !== 'all') {
      matchConditions['studentData.currentYear'] = parseInt(currentYear);
    }

    if (currentSem && currentSem !== 'all') {
      matchConditions['studentData.currentSem'] = parseInt(currentSem);
    }

    if (Object.keys(matchConditions).length > 0) {
      pipeline.push({ $match: matchConditions });
    }

    // --- PAGINATION LOGIC START ---
    
    // Count total documents after filtering
    const countPipeline = [...pipeline, { $count: "total" }];
    const countResult = await StudentPayment.aggregate(countPipeline);
    const totalPayments = countResult.length > 0 ? countResult[0].total : 0;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    // Sorting, Unwinding and Projecting
    pipeline.push(
      { $sort: { created_at: -1, payment_date: -1 } },
      { $unwind: { path: '$studentData', preserveNullAndEmptyArrays: true } },
      { $skip: skip },
      { $limit: parseInt(limit) },
      {
        $project: {
          _id: 1,
          student_id: {
            _id: '$studentData._id',
            full_name: { $ifNull: ['$studentData.full_name', '$studentData.name'] },
            name: '$studentData.name',
            admission_no: '$studentData.admission_no',
            email: '$studentData.email',
            session: '$studentData.session',
            currentYear: '$studentData.currentYear',
            currentSem: '$studentData.currentSem',
            course_id: '$studentData.course_id'
          },
          fee_structure_id: 1,
          installment_id: 1,
          receipt_id: 1,
          payment_date: 1,
          amount: 1,
          payment_mode: 1,
          transaction_reference: 1,
          bank_name: 1,
          remarks: 1,
          entered_by: 1,
          verified_by: 1,
          created_at: 1,
          updated_at: 1
        }
      }
    );

    // --- PAGINATION LOGIC END ---

    const payments = await StudentPayment.aggregate(pipeline);

    res.status(200).json({
      success: true,
      count: payments.length,
      total: totalPayments,
      page: parseInt(page),
      pages: Math.ceil(totalPayments / parseInt(limit)),
      data: payments,
    });
  } catch (error) {
    console.error("Get Payments Controller Error:", error);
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
    if (!oldPayment) return res.status(404).json({ success: false, message: "Payment not found" });

    // Fetch Student Name for Audit Log
    const student = await Student.findById(oldPayment.student_id);
    const studentName = student ? student.full_name : oldPayment.student_id;

    const updatedPayment = await StudentPayment.findByIdAndUpdate(req.params.id, req.body, { returnDocument: 'after' });

    if (req.body.amount && Number(req.body.amount) !== oldPayment.amount) {
      const diff = Number(req.body.amount) - oldPayment.amount;

      const instDoc = await StudentFeeInstallment.findOne({ 'installments._id': oldPayment.installment_id });
      
      if (instDoc) {
        const inst = instDoc.installments.id(oldPayment.installment_id);
        const newPaid = inst.amount_paid + diff;
        const newBal = inst.amount_due - newPaid;
        let newStatus = newBal <= 0 ? 'paid' : (newPaid > 0 ? 'partial' : 'pending');

        await StudentFeeInstallment.findOneAndUpdate(
          { 'installments._id': oldPayment.installment_id },
          { $set: { 
              'installments.$.amount_paid': newPaid, 
              'installments.$.balance_amount': newBal, 
              'installments.$.status': newStatus 
          } },
          { returnDocument: 'after' }
        );
      }
    }

    // Audit Log for Update
    createAuditLog({
      userId: req.user._id,
      userName: req.user.name || "Admin",
      moduleName: "Payment",
      actionPerformed: `Updated payment record for student ${studentName}`,
      ipAddress: req.ip,
    }).catch(err => console.error("Audit log failed:", err.message));

    res.status(200).json({ success: true, data: updatedPayment });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// DELETE PAYMENT
export const deletePayment = async (req, res) => {
  try {
    const payment = await StudentPayment.findById(req.params.id);
    if (!payment) return res.status(404).json({ success: false, message: "Payment not found" });

    // Fetch Student Name for Audit Log
    const student = await Student.findById(payment.student_id);
    const studentName = student ? student.full_name : payment.student_id;

    if (payment.installment_id) {
      const instDoc = await StudentFeeInstallment.findOne({ 'installments._id': payment.installment_id });
      
      if (instDoc) {
        const inst = instDoc.installments.id(payment.installment_id);
        const newPaid = inst.amount_paid - payment.amount;
        const newBal = inst.amount_due - newPaid;
        let newStatus = newPaid <= 0 ? 'pending' : (newBal <= 0 ? 'paid' : 'partial');

        await StudentFeeInstallment.findOneAndUpdate(
          { 'installments._id': payment.installment_id },
          { $set: { 
              'installments.$.amount_paid': newPaid, 
              'installments.$.balance_amount': newBal, 
              'installments.$.status': newStatus 
          } },
          { returnDocument: 'after' }
        );
      }
    }

    await StudentPayment.findByIdAndDelete(req.params.id);

    // Audit Log for Delete
    createAuditLog({
      userId: req.user._id,
      userName: req.user.name || "Admin",
      moduleName: "Payment",
      actionPerformed: `Deleted payment of ₹${payment.amount} for student ${studentName}`,
      ipAddress: req.ip,
    }).catch(err => console.error("Audit log failed:", err.message));

    res.status(200).json({ success: true, message: "Payment deleted and ledger reversed" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};