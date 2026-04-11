import PendingPayment from "../models/pendingPaymentModel.js";
import Student from "../models/studentModel.js";
import { createAuditLog } from "../services/auditLogService.js";
import mongoose from "mongoose";

// --- NEW: GET PENDING PAYMENTS BY STUDENT ID ---
export const getPendingPaymentsByStudent = async (req, res) => {
  try {
    const { studentId } = req.params;

    if (!studentId) {
      return res.status(400).json({
        success: false,
        message: "Student ID is required",
      });
    }

    const pendingList = await PendingPayment.find({
      student_id: studentId,
      status: { $ne: "paid" },
    }).sort({ due_date: 1 });

    res.status(200).json({
      success: true,
      count: pendingList.length,
      data: pendingList,
    });
  } catch (error) {
    console.error("Error fetching student pending payments:", error);
    res.status(500).json({
      success: false,
      message: "Internal Server Error",
    });
  }
};

// CREATE PENDING PAYMENT
export const createPendingPayment = async (req, res) => {
  try {
    const { student_id, due_amount, due_date, status, paymentType, title } = req.body;
    
    console.log('=== PENDING PAYMENT CREATION DEBUG ===');
    console.log('Request body:', { student_id, due_amount, due_date, status });

    if (!student_id || !due_amount || !due_date) {
      return res.status(400).json({
        success: false,
        message: "Missing required fields: student_id, due_amount, due_date"
      });
    }

    const student = await Student.findById(student_id);
    const studentName = student ? student.full_name : student_id;

    const pendingPayment = new PendingPayment({
      student_id,
      due_amount,
      due_date,
      status: status || "pending",
      paymentType,
      title,
      created_by: req.user._id
    });

    const savedPendingPayment = await pendingPayment.save();

    createAuditLog({
      userId: req.user._id,
      userName: req.user.name || "Unknown User",
      moduleName: "Pending Payments",
      actionPerformed: `Created pending payment of ₹${due_amount} for student ${studentName}`,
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

// GET ALL PENDING PAYMENTS (with filtering support & Pagination)
export const getPendingPayments = async (req, res) => {
  try {
    const { search, course, session, currentYear, currentSem, paymentType, page = 1, limit = 50 } = req.query;
    
    const pageNum = Math.max(1, parseInt(page));
    const limitNum = Math.max(1, parseInt(limit));
    const skip = (pageNum - 1) * limitNum;

    let pipeline = [];
    
    pipeline.push({
      $lookup: {
        from: 'students',
        localField: 'student_id',
        foreignField: '_id',
        as: 'studentData'
      }
    });
    
    let matchConditions = { status: { $ne: 'paid' } };
    
    if (search && search.trim()) {
      matchConditions = {
        ...matchConditions,
        'studentData.full_name': { $regex: search.trim(), $options: 'i' }
      };
    }
    
    if (course && course !== 'all') {
      try {
        const courseIdObj = new mongoose.Types.ObjectId(course);
        matchConditions = { ...matchConditions, 'studentData.course_id': courseIdObj };
      } catch (error) {
        console.log('ObjectId conversion error:', error.message);
      }
    }
    
    if (session && session !== 'all') {
      matchConditions = { ...matchConditions, 'studentData.session': session };
    }
    
    if (currentYear && currentYear !== 'all') {
      matchConditions = { ...matchConditions, 'studentData.currentYear': parseInt(currentYear) };
    }
    
    if (currentSem && currentSem !== 'all') {
      matchConditions = { ...matchConditions, 'studentData.currentSem': parseInt(currentSem) };
    }
    
    if (paymentType && paymentType !== 'all') {
      matchConditions = { ...matchConditions, paymentType: paymentType };
    }
    
    pipeline.push({ $match: matchConditions });

    const totalCountResult = await PendingPayment.aggregate([...pipeline, { $count: "total" }]);
    const totalRecords = totalCountResult.length > 0 ? totalCountResult[0].total : 0;
    
    pipeline.push(
      { $sort: { due_date: 1, created_at: -1 } },
      { $skip: skip },
      { $limit: limitNum },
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
          'studentData.full_name': 1,
          'studentData.email': 1,
          'studentData.session': 1,
          'studentData.currentYear': 1,
          'studentData.currentSem': 1,
          'studentData.course_id': 1
        }
      }
    );
    
    const pendingPayments = await PendingPayment.aggregate(pipeline);

    createAuditLog({
      userId: req.user?._id,
      userName: req.user?.name || "Unknown User",
      moduleName: "Pending Payments",
      actionPerformed: `Fetched pending payments list (Page: ${pageNum})`,
      ipAddress: req.ip,
    }).catch(err => console.error("Audit log failed:", err.message));

    const currentDate = new Date();

    const transformedPayments = pendingPayments.map(payment => {
      const dueDate = new Date(payment.due_date);
      const daysOverdue = Math.floor((currentDate - dueDate) / (1000 * 60 * 60 * 24));
      
      let dueStatus = 'pending';
      let dueStatusText = 'pending';
      
      if (daysOverdue > 0) {
        dueStatus = 'overdue';
        dueStatusText = 'overdue';
      } else if (daysOverdue < 0) {
        dueStatusText = `due in ${Math.abs(daysOverdue)} days`;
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
        title: payment.title || payment.paymentType,
        created_at: payment.created_at,
        updated_at: payment.updated_at,
        dueStatus,
        dueStatusText,
        daysOverdue
      };
    });

    res.status(200).json({
      success: true,
      count: transformedPayments.length,
      total: totalRecords,
      page: pageNum,
      pages: Math.ceil(totalRecords / limitNum),
      data: transformedPayments,
    });
  } catch (error) {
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
    res.status(500).json({ success: false, message: error.message });
  }
};

// UPDATE PENDING PAYMENT
export const updatePendingPayment = async (req, res) => {
  try {
    const { due_amount, due_date, status, updated_at } = req.body;

    const updatedPendingPayment = await PendingPayment.findByIdAndUpdate(
      req.params.id,
      { due_amount, due_date, status, updated_at },
      { new: true }
    );

    if (!updatedPendingPayment) {
      return res.status(404).json({ success: false, message: "Pending payment not found" });
    }

    const student = await Student.findById(updatedPendingPayment.student_id);
    const studentName = student ? student.full_name : updatedPendingPayment.student_id;

    if (req.user && req.user._id) {
      createAuditLog({
        userId: req.user._id,
        userName: req.user.name || "Unknown User",
        moduleName: "Pending Payments",
        actionPerformed: `Updated pending payment for student ${studentName}`,
        ipAddress: req.ip,
      }).catch(err => console.error("Audit log failed:", err.message));
    }

    res.status(200).json({
      success: true,
      message: "Pending payment updated successfully",
      data: updatedPendingPayment,
    });
  } catch (error) {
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

    const student = await Student.findById(pendingPayment.student_id);
    const studentName = student ? student.full_name : pendingPayment.student_id;

    await PendingPayment.findByIdAndDelete(req.params.id);

    createAuditLog({
      userId: req.user._id,
      userName: req.user.name || "Unknown User",
      moduleName: "Pending Payments",
      actionPerformed: `Deleted pending payment for student ${studentName}`,
      ipAddress: req.ip,
    }).catch(err => console.error("Audit log failed:", err.message));

    res.status(200).json({
      success: true,
      message: "Pending payment deleted successfully",
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// GET PENDING PAYMENTS SUMMARY
export const getPendingPaymentsSummary = async (req, res) => {
  try {
    const { search, course, session, currentYear, currentSem } = req.query;
    
    let pipeline = [];
    
    pipeline.push({
      $lookup: {
        from: 'students',
        localField: 'student_id',
        foreignField: '_id',
        as: 'studentData'
      }
    });
    
    let matchConditions = { status: { $ne: 'paid' } };
    
    if (search && search.trim()) {
      matchConditions = {
        ...matchConditions,
        'studentData.full_name': { $regex: search.trim(), $options: 'i' }
      };
    }
    
    if (course && course !== 'all') {
      try {
        const courseIdObj = new mongoose.Types.ObjectId(course);
        matchConditions = { ...matchConditions, 'studentData.course_id': courseIdObj };
      } catch (error) {}
    }
    
    if (session && session !== 'all') {
      matchConditions = { ...matchConditions, 'studentData.session': session };
    }
    
    if (currentYear && currentYear !== 'all') {
      matchConditions = { ...matchConditions, 'studentData.currentYear': parseInt(currentYear) };
    }
    
    if (currentSem && currentSem !== 'all') {
      matchConditions = { ...matchConditions, 'studentData.currentSem': parseInt(currentSem) };
    }
    
    pipeline.push({ $match: matchConditions });
    
    pipeline.push(
      { $sort: { due_date: 1, created_at: -1 } },
      {
        $project: {
          _id: 1,
          due_amount: 1,
          status: 1,
        }
      }
    );
    
    const pendingPayments = await PendingPayment.aggregate(pipeline);

    createAuditLog({
      userId: req.user?._id,
      userName: req.user?.name || "Unknown User",
      moduleName: "Pending Payments",
      actionPerformed: "Viewed pending payments dashboard summary",
      ipAddress: req.ip,
    }).catch(err => console.error("Audit log failed:", err.message));

    let totalDueAmount = 0;
    let pendingCount = 0;
    let totalAmountPaid = 0;
    const statusCounts = {};
    
    pendingPayments.forEach(payment => {
      totalDueAmount += payment.due_amount;
      pendingCount++;
      const status = payment.status || "pending";
      statusCounts[status] = (statusCounts[status] || 0) + 1;
      
      if (status === 'partial') {
        totalAmountPaid += (payment.due_amount * 0.2); 
      }
    });

    res.status(200).json({
      success: true,
      data: {
        totalDueAmount,
        totalAmountDue: totalDueAmount,
        totalAmountPaid,
        totalBalance: totalDueAmount - totalAmountPaid,
        pendingCount,
        statusCounts,
        totalPayments: pendingPayments.length
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to fetch pending payments summary" });
  }
};

// --- ADDED: GET ALL PENDING PAYMENTS FOR DOWNLOAD (Excel/PDF) ---
export const getAllPendingPaymentsForDownload = async (req, res) => {
  try {
    // Isme hum bina pagination ke saara data nikalenge taaki user poori file download kar sake
    const pendingPayments = await PendingPayment.find({ status: { $ne: 'paid' } })
      .populate({
        path: 'student_id',
        select: 'full_name email roll_no session currentYear',
        model: 'Student'
      })
      .sort({ due_date: 1 });

    res.status(200).json({
      success: true,
      data: pendingPayments
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};