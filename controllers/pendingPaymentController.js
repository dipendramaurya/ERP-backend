import PendingPayment from "../models/pendingPaymentModel.js";
import Student from "../models/studentModel.js";
import { createAuditLog } from "../services/auditLogService.js";
import mongoose from "mongoose";

// CREATE PENDING PAYMENT
export const createPendingPayment = async (req, res) => {
  try {
    const { student_id, due_amount, due_date, status } = req.body;
    
    console.log('=== PENDING PAYMENT CREATION DEBUG ===');
    console.log('Request body:', { student_id, due_amount, due_date, status });
    console.log('User:', req.user);

    // Validate required fields
    if (!student_id || !due_amount || !due_date) {
      return res.status(400).json({
        success: false,
        message: "Missing required fields: student_id, due_amount, due_date"
      });
    }

    // Create pending payment record
    const pendingPayment = new PendingPayment({
      student_id,
      due_amount,
      due_date,
      status: status || "pending",
      created_by: req.user._id
    });

    const savedPendingPayment = await pendingPayment.save();
    console.log('Pending payment saved:', savedPendingPayment);

    // Audit log
    createAuditLog({
      userId: req.user._id,
      userName: req.user.name || "Admin",
      moduleName: "Pending Payment",
      actionPerformed: `Created pending payment of ₹${due_amount} for student ${student_id}`,
      ipAddress: req.ip,
    }).catch(err => console.error("Audit log failed:", err.message));

    res.status(201).json({
      success: true,
      message: "Pending payment created successfully",
      data: savedPendingPayment,
    });
  } catch (error) {
    console.error('Pending payment creation error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// GET ALL PENDING PAYMENTS (with filtering support)
export const getPendingPayments = async (req, res) => {
  try {
    const { search, course, session, currentYear, currentSem, paymentType } = req.query;
    
    console.log('=== PENDING PAYMENT FILTER DEBUG ===');
    console.log('Query parameters:', { search, course, session, currentYear, currentSem, paymentType });
    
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
    let matchConditions = { status: { $ne: 'paid' } }; // Always exclude paid payments
    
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
    
    // Filter by payment type
    if (paymentType && paymentType !== 'all') {
      matchConditions = {
        ...matchConditions,
        paymentType: paymentType
      };
      console.log('Added payment type condition:', matchConditions);
    }
    
    // Add match stage
    pipeline.push({ $match: matchConditions });
    console.log('Final match conditions:', JSON.stringify(matchConditions, null, 2));
    
    // Add sort and project stages
    pipeline.push(
      { $sort: { due_date: 1, created_at: -1 } }, // Sort by due date ascending, then creation date
      {
        $project: {
          _id: 1,
          student_id: 1,
          due_amount: 1,
          due_date: 1,
          status: 1,
          paymentType: 1,
          title: 1,
          created_at: 1,
          updated_at: 1,
          // Project populated student fields
          'studentData.full_name': 1,
          'studentData.email': 1,
          'studentData.session': 1,
          'studentData.currentYear': 1,
          'studentData.currentSem': 1,
          'studentData.course_id': 1
        }
      }
    );
    
    console.log('Final pipeline:', JSON.stringify(pipeline, null, 2));
    
    const pendingPayments = await PendingPayment.aggregate(pipeline);
    console.log('Aggregation result count:', pendingPayments.length);
    console.log('=== END PENDING PAYMENT FILTER DEBUG ===');

    const currentDate = new Date();

    // Transform data to match frontend expectations
    const transformedPayments = pendingPayments.map(payment => {
      const dueDate = new Date(payment.due_date);
      const daysOverdue = Math.floor((currentDate - dueDate) / (1000 * 60 * 60 * 24));
      
      let dueStatus = 'pending';
      let dueStatusText = 'pending';
      
      if (daysOverdue > 0) {
        dueStatus = 'overdue';
        dueStatusText = 'overdue';
      } else if (daysOverdue < 0) {
        const daysUntilDue = Math.abs(daysOverdue);
        dueStatusText = `due in ${daysUntilDue} days`;
      } else {
        dueStatusText = 'due today';
      }

      return {
        _id: payment._id,
        student_id: payment.student_id,
        student_name: payment.studentData?.[0]?.full_name || 'Unknown',
        student_email: payment.studentData?.[0]?.email || '',
        due_amount: payment.due_amount,
        due_date: payment.due_date,
        status: payment.status,
        paymentType: payment.paymentType,
        title: payment.title || payment.paymentType, // Use title if available, fallback to paymentType
        created_at: payment.created_at,
        updated_at: payment.updated_at,
        dueStatus: dueStatus,
        dueStatusText: dueStatusText,
        daysOverdue: daysOverdue
      };
    });

    res.status(200).json({
      success: true,
      count: transformedPayments.length,
      data: transformedPayments,
    });
  } catch (error) {
    console.error('Aggregation error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// GET PENDING PAYMENT BY ID
export const getPendingPaymentById = async (req, res) => {
  try {
    const pendingPayment = await PendingPayment.findById(req.params.id)
      .populate({
        path: 'student_id',
        select: '_id full_name email',
        model: 'Student'
      });

    if (!pendingPayment) {
      return res.status(404).json({ success: false, message: "Pending payment not found" });
    }

    // Transform the data to match frontend expectations
    const transformedPayment = {
      _id: pendingPayment._id,
      student_id: pendingPayment.student_id._id,
      student_name: pendingPayment.student_id.full_name,
      student_email: pendingPayment.student_id.email,
      due_amount: pendingPayment.due_amount,
      due_date: pendingPayment.due_date,
      status: pendingPayment.status,
      paymentType: pendingPayment.paymentType,
      created_at: pendingPayment.created_at,
      updated_at: pendingPayment.updated_at
    };

    res.status(200).json({
      success: true,
      data: transformedPayment,
    });
  } catch (error) {
    console.error('Error fetching pending payment:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// UPDATE PENDING PAYMENT
export const updatePendingPayment = async (req, res) => {
  try {
    const { due_amount, due_date, status, updated_at } = req.body;

    console.log('=== DEBUG: Updating pending payment:', req.params.id);
    console.log('=== DEBUG: Update data:', { due_amount, due_date, status, updated_at });
    console.log('=== DEBUG: User:', req.user);

    const updatedPendingPayment = await PendingPayment.findByIdAndUpdate(
      req.params.id,
      { due_amount, due_date, status, updated_at },
      { new: true }
    );

    if (!updatedPendingPayment) {
      console.log('=== DEBUG: Pending payment not found');
      return res.status(404).json({ success: false, message: "Pending payment not found" });
    }

    console.log('=== DEBUG: Updated pending payment:', updatedPendingPayment);

    // Audit log (only if user is available)
    if (req.user && req.user._id) {
      createAuditLog({
        userId: req.user._id,
        userName: req.user.name || "Admin",
        moduleName: "Pending Payment",
        actionPerformed: `Updated pending payment for student ${updatedPendingPayment.student_id}`,
        ipAddress: req.ip,
      }).catch(err => console.error("Audit log failed:", err.message));
    }

    res.status(200).json({
      success: true,
      message: "Pending payment updated successfully",
      data: updatedPendingPayment,
    });
  } catch (error) {
    console.error('Error updating pending payment:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// DELETE PENDING PAYMENT
export const deletePendingPayment = async (req, res) => {
  try {
    const pendingPayment = await PendingPayment.findById(req.params.id);

    if (!pendingPayment) {
      return res.status(404).json({ success: false, message: "Pending payment not found" });
    }

    await PendingPayment.findByIdAndDelete(req.params.id);

    // Audit log
    createAuditLog({
      userId: req.user._id,
      userName: req.user.name || "Admin",
      moduleName: "Pending Payment",
      actionPerformed: `Deleted pending payment for student ${pendingPayment.student_id}`,
      ipAddress: req.ip,
    }).catch(err => console.error("Audit log failed:", err.message));

    res.status(200).json({
      success: true,
      message: "Pending payment deleted successfully",
    });
  } catch (error) {
    console.error('Error deleting pending payment:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// GET PENDING PAYMENTS SUMMARY (with filtering support)
export const getPendingPaymentsSummary = async (req, res) => {
  try {
    const { search, course, session, currentYear, currentSem } = req.query;
    
    console.log('=== PENDING PAYMENT SUMMARY FILTER DEBUG ===');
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
    let matchConditions = { status: { $ne: 'paid' } }; // Always exclude paid payments
    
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
    
    // Filter by payment type\n    if (paymentType && paymentType !== 'all') {\n      matchConditions = {\n        ...matchConditions,\n        paymentType: paymentType\n      };\n      console.log('Added payment type condition:', matchConditions);\n    }\n    \n    // Add match stage
    pipeline.push({ $match: matchConditions });
    console.log('Final match conditions:', JSON.stringify(matchConditions, null, 2));
    
    // Add sort and project stages
    pipeline.push(
      { $sort: { due_date: 1, created_at: -1 } },
      {
        $project: {
          _id: 1,
          student_id: 1,
          due_amount: 1,
          due_date: 1,
          status: 1,
          paymentType: 1,
          title: 1,
          created_at: 1,
          updated_at: 1,
          // Project populated student fields
          'studentData.full_name': 1,
          'studentData.email': 1,
          'studentData.session': 1,
          'studentData.currentYear': 1,
          'studentData.currentSem': 1,
          'studentData.course_id': 1
        }
      }
    );
    
    console.log('Final pipeline:', JSON.stringify(pipeline, null, 2));
    
    const pendingPayments = await PendingPayment.aggregate(pipeline);
    console.log('Aggregation result count:', pendingPayments.length);
    console.log('=== END PENDING PAYMENT SUMMARY FILTER DEBUG ===');

    let totalDueAmount = 0;
    let pendingCount = 0;
    let totalAmountPaid = 0;
    const statusCounts = {};
    
    pendingPayments.forEach(payment => {
      totalDueAmount += payment.due_amount;
      pendingCount++;
      
      const status = payment.status || "pending";
      statusCounts[status] = (statusCounts[status] || 0) + 1;
      
      // For partial payments, we need to estimate what's been paid
      // This is a simplified approach - in production you'd track original amounts separately
      if (status === 'partial') {
        // Estimate original amount was higher than current due amount
        // Assuming partial payments have reduced to due amount from original
        const estimatedOriginalAmount = payment.due_amount * 1.5; // Rough estimate
        const estimatedPaidAmount = estimatedOriginalAmount - payment.due_amount;
        totalAmountPaid += Math.max(0, estimatedPaidAmount);
      }
    });

    // Calculate balance
    const totalBalance = totalDueAmount - totalAmountPaid;

    res.status(200).json({
      success: true,
      data: {
        totalDueAmount,
        totalAmountDue, // Alias for frontend compatibility
        totalAmountPaid,
        totalBalance,
        pendingCount,
        statusCounts,
        totalPayments: pendingPayments.length
      }
    });
  } catch (error) {
    console.error('Summary aggregation error:', error);
    res.status(500).json({ success: false, message: "Failed to fetch pending payments summary" });
  }
};
