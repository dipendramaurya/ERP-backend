// controllers/studentFeeInstallmentController.js
import StudentFeeInstallment from "../models/studentFeeInstallmentModel.js";
import mongoose from "mongoose";
import { createAuditLog } from "../services/auditLogService.js";

// CREATE INSTALLMENT PLAN
export const createInstallments = async (req, res) => {
  try {
    const data = new StudentFeeInstallment(req.body);
    const savedData = await data.save();

    // Audit log
    try {
      await createAuditLog({
        userId: req.user._id,
        userName: req.user.name || "Unknown User",
        moduleName: "Student Fee Installment",
        actionPerformed: `Created installment plan for student ${req.body.student_id}`,
        ipAddress: req.ip,
      });
    } catch (err) {
      console.error("Audit log failed:", err.message);
    }

    res.status(201).json({
      success: true,
      message: "Installment plan created",
      data: savedData
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// GET ALL INSTALLMENT PLANS (with filtering support)
export const getInstallments = async (req, res) => {
  try {
    const { search, course, session, currentYear, currentSem } = req.query;
    
    console.log('=== FEE INSTALLMENT FILTER DEBUG ===');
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
    
    // Lookup stage to populate fee structure data
    pipeline.push({
      $lookup: {
        from: 'feestructures',
        localField: 'fee_structure_id',
        foreignField: '_id',
        as: 'feeStructureData'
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
    
    // Add sort and project stages
    pipeline.push(
      { $sort: { createdAt: -1 } },
      {
        $project: {
          student_id: 1,
          fee_structure_id: 1,
          installments: 1,
          remarks: 1,
          created_at: 1,
          updated_at: 1,
          // Project populated student fields
          'studentData.full_name': 1,
          'studentData.email': 1,
          'studentData.admission_no': 1,
          'studentData.session': 1,
          'studentData.currentYear': 1,
          'studentData.currentSem': 1,
          'studentData.course_id': 1,
          // Project populated fee structure fields
          'feeStructureData.course_fee': 1,
          'feeStructureData.admission_fee': 1,
          'feeStructureData.tuition_fee': 1,
          'feeStructureData.exam_fee': 1,
          'feeStructureData.hostel_fee': 1,
          'feeStructureData.transport_fee': 1,
          'feeStructureData.other_fee': 1,
          'feeStructureData.gross_total': 1,
          'feeStructureData.scholarship_amount': 1,
          'feeStructureData.concession_amount': 1,
          'feeStructureData.net_total': 1,
          'feeStructureData.status': 1
        }
      }
    );
    
    console.log('Final pipeline:', JSON.stringify(pipeline, null, 2));
    
    const data = await StudentFeeInstallment.aggregate(pipeline);
    console.log('Aggregation result count:', data.length);
    console.log('=== END FEE INSTALLMENT FILTER DEBUG ===');

    // Optional audit log
    try {
      await createAuditLog({
        userId: req.user._id,
        userName: req.user.name || "Unknown User",
        moduleName: "Student Fee Installment",
        actionPerformed: `Fetched all installment plans with filters`,
        ipAddress: req.ip,
      });
    } catch (err) {
      console.error("Audit log failed:", err.message);
    }

    res.status(200).json({
      success: true,
      count: data.length,
      data
    });

  } catch (error) {
    console.error('Aggregation error:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// GET INSTALLMENT BY ID
export const getInstallmentById = async (req, res) => {
  try {
    const data = await StudentFeeInstallment.findById(req.params.id)
      .populate("student_id", "full_name email admission_no session")
      .populate("fee_structure_id", "course_fee admission_fee tuition_fee exam_fee hostel_fee transport_fee other_fee gross_total scholarship_amount concession_amount net_total status");

    if (!data) {
      return res.status(404).json({
        success: false,
        message: "Installment plan not found"
      });
    }

    // Optional audit log
    try {
      await createAuditLog({
        userId: req.user._id,
        userName: req.user.name || "Unknown User",
        moduleName: "Student Fee Installment",
        actionPerformed: `Fetched installment plan ${req.params.id}`,
        ipAddress: req.ip,
      });
    } catch (err) {
      console.error("Audit log failed:", err.message);
    }

    res.status(200).json({
      success: true,
      data
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// UPDATE INSTALLMENT PLAN
export const updateInstallments = async (req, res) => {
  try {
    const updated = await StudentFeeInstallment.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Installment plan not found"
      });
    }

    // Audit log
    try {
      await createAuditLog({
        userId: req.user._id,
        userName: req.user.name || "Unknown User",
        moduleName: "Student Fee Installment",
        actionPerformed: `Updated installment plan ${req.params.id} for student ${req.body.student_id}`,
        ipAddress: req.ip,
      });
    } catch (err) {
      console.error("Audit log failed:", err.message);
    }

    res.status(200).json({
      success: true,
      message: "Installments updated",
      data: updated
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// DELETE INSTALLMENT PLAN
export const deleteInstallments = async (req, res) => {
  try {
    const deleted = await StudentFeeInstallment.findByIdAndDelete(req.params.id);

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Installment plan not found"
      });
    }

    // Audit log
    try {
      await createAuditLog({
        userId: req.user._id,
        userName: req.user.name || "Unknown User",
        moduleName: "Student Fee Installment",
        actionPerformed: `Deleted installment plan ${req.params.id} for student ${deleted.student_id}`,
        ipAddress: req.ip,
      });
    } catch (err) {
      console.error("Audit log failed:", err.message);
    }

    res.status(200).json({
      success: true,
      message: "Installment plan deleted"
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};