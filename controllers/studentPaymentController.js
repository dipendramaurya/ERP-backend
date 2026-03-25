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

    // Check if this is from new pending payment system
    if (pending_payment_id) {
      console.log('Processing pending payment system...');
      
      // Find the pending payment
      const pendingPayment = await PendingPayment.findById(pending_payment_id);
      
      if (!pendingPayment) {
        return res.status(404).json({
          success: false,
          message: "Pending payment not found"
        });
      }
      
      console.log('Found pending payment:', pendingPayment);
      
      // Calculate remaining amount
      const remainingAmount = pendingPayment.due_amount - amount;
      
      // Determine new status
      let newStatus = pendingPayment.status;
      if (remainingAmount <= 0) {
        newStatus = 'paid';
      } else if (remainingAmount < pendingPayment.due_amount) {
        newStatus = 'partial';
      }
      
      console.log('Payment calculation:', {
        originalAmount: pendingPayment.due_amount,
        paidAmount: amount,
        remainingAmount,
        newStatus
      });
      
      // Update pending payment
      const updatedPendingPayment = await PendingPayment.findByIdAndUpdate(
        pending_payment_id,
        {
          due_amount: Math.max(0, remainingAmount), // Don't go below 0
          status: newStatus,
          updated_at: new Date()
        },
        { new: true }
      );
      
      console.log('Updated pending payment:', updatedPendingPayment);
      
      // Create payment record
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
      
      const savedPayment = await payment.save();
      console.log('Payment saved:', savedPayment);
      
      // Audit log
      createAuditLog({
        userId: req.user._id,
        userName: req.user.name || "Admin",
        moduleName: "Student Payment",
        actionPerformed: `Recorded payment of ₹${amount} for student ${student_id} (Pending Payment ID: ${pending_payment_id}, Remaining: ₹${remainingAmount})`,
        ipAddress: req.ip,
      }).catch(err => console.error("Audit log failed:", err.message));
      
      return res.status(201).json({
        success: true,
        message: "Payment recorded successfully",
        data: savedPayment,
        updatedPendingPayment: updatedPendingPayment
      });
    }

    // Check if this is a uniform fees payment (old system)
    const isUniformPayment = installment_id && installment_id.startsWith('uniform_');
    
    if (isUniformPayment) {
      // Handle uniform fees payment - update fee structure directly
      console.log('Processing uniform fees payment...');
      
      // Find the student fee structure
      const StudentFeeStructure = require("../models/studentFeeStructureModel.js");
      const feeStructure = await StudentFeeStructure.findOne({ student_id });
      
      if (feeStructure) {
        // Update uniform fees status and add payment record
        const updatedFeeStructure = await StudentFeeStructure.findByIdAndUpdate(
          feeStructure._id,
          { isUniformFeesPaid: true },
          { new: true }
        );
        
        console.log('Updated fee structure:', updatedFeeStructure);
        
        // Create payment record without installment_id (uniform fees don't have installments)
        const payment = new StudentPayment({
          student_id,
          amount,
          entered_by: req.user._id,
          payment_date: new Date(),
          // Don't set installment_id for uniform fees
        });
        
        const savedPayment = await payment.save();
        console.log('Uniform fees payment saved:', savedPayment);
        
        // Audit log
        createAuditLog({
          userId: req.user._id,
          userName: req.user.name || "Admin",
          moduleName: "Student Payment",
          actionPerformed: `Recorded uniform fees payment of ₹${amount} for student ${student_id}`,
          ipAddress: req.ip,
        }).catch(err => console.error("Audit log failed:", err.message));
        
        return res.status(201).json({
          success: true,
          message: "Uniform fees payment recorded successfully",
          data: savedPayment,
        });
      } else {
        return res.status(404).json({
          success: false,
          message: "Student fee structure not found"
        });
      }
    } else {
      // Handle regular installment payment (old system)
      console.log('Processing regular installment payment...');
      
      // 1. Payment record save karein
      const payment = new StudentPayment({
        ...req.body,
        entered_by: req.user._id, 
      });
      const savedPayment = await payment.save();
      console.log('Payment saved:', savedPayment);

      // 2. AUTOMATIC LEDGER UPDATE
      if (installment_id) {
        console.log('Updating installment:', installment_id);
        
        // Find the StudentFeeInstallment document that contains this installment
        const installmentDoc = await StudentFeeInstallment.findOne({
          'installments._id': installment_id
        });
        console.log('Found installment document:', installmentDoc);
        
        if (installmentDoc) {
          // Find the specific installment within the array
          const installment = installmentDoc.installments.id(installment_id);
          console.log('Found specific installment:', installment);
          
          if (installment) {
            const newAmountPaid = installment.amount_paid + amount;
            const newBalanceAmount = installment.amount_due - newAmountPaid;
            
            console.log('Calculations:', {
              currentAmountPaid: installment.amount_paid,
              paymentAmount: amount,
              newAmountPaid,
              amountDue: installment.amount_due,
              newBalanceAmount
            });
          
            // Determine new status
            let newStatus = installment.status;
            if (newBalanceAmount <= 0) {
              newStatus = 'paid';
            } else if (newAmountPaid > 0) {
              newStatus = 'partial';
            }
            
            console.log('Status change:', {
              oldStatus: installment.status,
              newStatus
            });

            // Update the specific installment within the array
            const updatedInstallmentDoc = await StudentFeeInstallment.findOneAndUpdate(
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
          
            console.log('Updated installment document:', updatedInstallmentDoc);
          
            // Get the updated installment for logging
            const updatedInstallment = updatedInstallmentDoc.installments.id(installment_id);
            console.log('Updated specific installment:', updatedInstallment);
          } else {
            console.log('Installment not found in array!');
          }
        } else {
          console.log('Installment document not found!');
        }
      } else {
        console.log('No installment_id provided');
      }

      // Audit log (Non-blocking)
      createAuditLog({
        userId: req.user._id,
        userName: req.user.name || "Admin",
        moduleName: "Student Payment",
        actionPerformed: `Recorded payment of ₹${amount} for student ${student_id}`,
        ipAddress: req.ip,
      }).catch(err => console.error("Audit log failed:", err.message));

      console.log('=== PAYMENT CREATION COMPLETE ===');

      res.status(201).json({
        success: true,
        message: "Payment recorded and ledger updated successfully",
        data: savedPayment,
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
    
    console.log('Final pipeline:', JSON.stringify(pipeline, null, 2));
    
    const payments = await StudentPayment.aggregate(pipeline);
    console.log('Aggregation result count:', payments.length);
    console.log('Sample payment record:', JSON.stringify(payments[0] || {}, null, 2));
    console.log('All payment records with student data:', payments.map(p => ({
      paymentId: p._id,
      studentId: p.student_id,
      studentData: p.studentData,
      studentName: p.studentData?.full_name || p.studentData?.name || 'NOT_FOUND'
    })));
    console.log('=== END PAYMENT FILTER DEBUG ===');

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
      
      // Get the installment to recalculate status and balance
      const installment = await StudentFeeInstallment.findById(oldPayment.installment_id);
      if (installment) {
        const newAmountPaid = installment.amount_paid + diff;
        const newBalanceAmount = installment.amount_due - newAmountPaid;
        
        // Determine new status
        let newStatus = installment.status;
        if (newBalanceAmount <= 0) {
          newStatus = 'paid';
        } else if (newAmountPaid > 0) {
          newStatus = 'partial';
        } else {
          newStatus = 'pending';
        }

        // Update installment with new values
        await StudentFeeInstallment.findByIdAndUpdate(oldPayment.installment_id, {
          amount_paid: newAmountPaid,
          balance_amount: newBalanceAmount,
          status: newStatus
        });
      }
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
      // Get the installment to recalculate status and balance
      const installment = await StudentFeeInstallment.findById(payment.installment_id);
      if (installment) {
        const newAmountPaid = installment.amount_paid - payment.amount;
        const newBalanceAmount = installment.amount_due - newAmountPaid;
        
        // Determine new status
        let newStatus = installment.status;
        if (newAmountPaid <= 0) {
          newStatus = 'pending';
        } else if (newBalanceAmount <= 0) {
          newStatus = 'paid';
        } else {
          newStatus = 'partial';
        }

        // Update installment with new values
        await StudentFeeInstallment.findByIdAndUpdate(payment.installment_id, {
          amount_paid: newAmountPaid,
          balance_amount: newBalanceAmount,
          status: newStatus
        });
      }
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