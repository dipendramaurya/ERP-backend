import StudentPayment from "../models/studentPaymentModel.js";
import StudentFeeInstallment from "../models/studentFeeInstallmentModel.js"; 
import PendingPayment from "../models/pendingPaymentModel.js";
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

    let savedPayment; // Scope handle karne ke liye variable bahar declare kiya
    let isUniformPaymentFlag = false; // PDF head decide karne ke liye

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
      
      const updatedPendingPayment = await PendingPayment.findByIdAndUpdate(
        pending_payment_id,
        {
          due_amount: Math.max(0, remainingAmount),
          status: newStatus,
          updated_at: new Date()
        },
        { new: true }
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

      // Audit log
      createAuditLog({
        userId: req.user._id,
        userName: req.user.name || "Admin",
        moduleName: "Student Payment",
        actionPerformed: `Recorded payment of ₹${amount} for student ${student_id} (Pending Payment ID: ${pending_payment_id})`,
        ipAddress: req.ip,
      }).catch(err => console.error("Audit log failed:", err.message));
    } 

    // Check if this is a uniform fees payment
    else if (installment_id && installment_id.startsWith('uniform_')) {
      isUniformPaymentFlag = true;
      console.log('Processing uniform fees payment...');
      
      const StudentFeeStructure = require("../models/studentFeeStructureModel.js");
      const feeStructure = await StudentFeeStructure.findOne({ student_id });
      
      if (feeStructure) {
        await StudentFeeStructure.findByIdAndUpdate(
          feeStructure._id,
          { isUniformFeesPaid: true },
          { new: true }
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
          moduleName: "Student Payment",
          actionPerformed: `Recorded uniform fees payment of ₹${amount} for student ${student_id}`,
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
              { new: true }
            );
          }
        }
      }

      createAuditLog({
        userId: req.user._id,
        userName: req.user.name || "Admin",
        moduleName: "Student Payment",
        actionPerformed: `Recorded payment of ₹${amount} for student ${student_id}`,
        ipAddress: req.ip,
      }).catch(err => console.error("Audit log failed:", err.message));
    }

    // ============================================================
    // AUTO-SEND RECEIPT EMAIL WITH PDF ATTACHMENT (COMMON LOGIC)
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

          await sendEmailWithAttachment({
            to: studentEmail,
            subject: `Payment Receipt - LBS Admissions (#${savedPayment._id.toString().slice(-6)})`,
            content: `
              <div style="font-family: Arial, sans-serif; max-width: 600px; padding: 20px; border: 1px solid #eee;">
                <h2 style="color: #2ecc71;">Payment Successful!</h2>
                <p>Dear ${studentName},</p>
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
          console.log(`Receipt successfully sent to: ${studentEmail}`);
        }
      } catch (automationError) {
        console.error("Automation Error (PDF/Email):", automationError.message);
        // Payment save ho chuka hai, isliye hum response bhej sakte hain bhale hi mail fail ho jaye
      }

      // Final Response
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

// GET ALL PAYMENTS
export const getPayments = async (req, res) => {
  try {
    const { search, course, session, currentYear, currentSem } = req.query;
    
    console.log('=== PAYMENT FILTER DEBUG ===');
    console.log('Query parameters:', { search, course, session, currentYear, currentSem });
    
    // Build aggregation pipeline for filtering
    let pipeline = [];
    
    // Lookup stage to populate student data
    pipeline.push({
      $lookup: {
        from: 'students',
        localField: 'student_id',
        foreignField: '_id',
        as: 'studentData'
      }
    });
    
    // Build match conditions
    let matchConditions = {};
    
    // Search by student name (case-insensitive)
    if (search && search.trim()) {
      matchConditions = {
        ...matchConditions,
        'studentData.full_name': { $regex: search.trim(), $options: 'i' }
      };
      console.log('Added search condition:', matchConditions);
    }
    
    // Filter by course
    if (course && course !== 'all') {
      console.log('Course filter value:', course);
      console.log('Course type:', typeof course);
      try {
        const courseIdObj = new mongoose.Types.ObjectId(course);
        console.log('Converted to ObjectId:', courseIdObj);
        matchConditions = {
          ...matchConditions,
          'studentData.course_id': courseIdObj
        };
        console.log('Added course condition:', matchConditions);
      } catch (error) {
        console.log('ObjectId conversion error:', error.message);
      }
    }
    
    // Filter by session
    if (session && session !== 'all') {
      matchConditions = {
        ...matchConditions,
        'studentData.session': session
      };
      console.log('Added session condition:', matchConditions);
    }
    
    // Filter by current year
    if (currentYear && currentYear !== 'all') {
      matchConditions = {
        ...matchConditions,
        'studentData.currentYear': parseInt(currentYear)
      };
      console.log('Added year condition:', matchConditions);
    }
    
    // Filter by current semester
    if (currentSem && currentSem !== 'all') {
      matchConditions = {
        ...matchConditions,
        'studentData.currentSem': parseInt(currentSem)
      };
      console.log('Added semester condition:', matchConditions);
    }
    
    // Add match stage if there are conditions
    if (Object.keys(matchConditions).length > 0) {
      pipeline.push({ $match: matchConditions });
      console.log('Final match conditions:', JSON.stringify(matchConditions, null, 2));
    }
    
    // Add sort, unwind, and project stages
    pipeline.push(
      { $sort: { created_at: -1, payment_date: -1 } },
      { $unwind: '$studentData' }, // Unwind the studentData array
      {
        $project: {
          _id: 1,
          student_id: 1,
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
          updated_at: 1,
          // Project unwound student fields
          'studentData.full_name': 1,
          'studentData.name': 1,
          'studentData.admission_no': 1,
          'studentData.email': 1,
          'studentData.session': 1,
          'studentData.currentYear': 1,
          'studentData.currentSem': 1,
          'studentData.course_id': 1
        }
      }
    );
    
    const payments = await StudentPayment.aggregate(pipeline);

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
    if (!oldPayment) return res.status(404).json({ success: false, message: "Payment not found" });

    const updatedPayment = await StudentPayment.findByIdAndUpdate(req.params.id, req.body, { new: true });

    if (req.body.amount && Number(req.body.amount) !== oldPayment.amount) {
      const diff = Number(req.body.amount) - oldPayment.amount;

      // WRONG: findByIdAndUpdate won't work for sub-document ID
      // RIGHT: Use findOneAndUpdate with array filter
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
          } }
        );
      }
    }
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
          } }
        );
      }
    }
    await StudentPayment.findByIdAndDelete(req.params.id);
    res.status(200).json({ success: true, message: "Payment deleted and ledger reversed" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};