// controllers/studentFeeInstallmentController.js
import StudentFeeInstallment from "../models/studentFeeInstallmentModel.js";
import Student from "../models/studentModel.js"; // Student model import kiya
import mongoose from "mongoose";
import { createAuditLog } from "../services/auditLogService.js";

// CREATE INSTALLMENT PLAN
export const createInstallments = async (req, res) => {
  try {
    const data = new StudentFeeInstallment(req.body);
    const savedData = await data.save();

    // --- NEW: Fetch Student Name for Audit Log ---
    const studentDoc = await Student.findById(req.body.student_id);
    const studentNameForLog = studentDoc ? studentDoc.full_name : req.body.student_id;

    // 🔹 AUDIT LOG: Plan Creation (Fixed Module Name)
    try {
      await createAuditLog({
        userId: req.user._id,
        userName: req.user.name || "Unknown User",
        moduleName: "STUDENT FEE INSTALLMENT",
        actionPerformed: `Created new installment plan for student: ${studentNameForLog}`,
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

// GET ALL INSTALLMENT PLANS (Updated with Pagination & Filtering)
export const getInstallments = async (req, res) => {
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
    
    console.log('=== FEE INSTALLMENT FILTER DEBUG ===');
    console.log('Query parameters:', { search, course, session, currentYear, currentSem, page, limit });
    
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
      matchConditions['studentData.full_name'] = { $regex: search.trim(), $options: 'i' };
    }
    
    // Filter by course
    if (course && course !== 'all') {
      try {
        const courseIdObj = new mongoose.Types.ObjectId(course);
        matchConditions['studentData.course_id'] = courseIdObj;
      } catch (error) {
        console.log('ObjectId conversion error:', error.message);
      }
    }
    
    // Filter by session
    if (session && session !== 'all') {
      matchConditions['studentData.session'] = session;
    }
    
    // Filter by current year
    if (currentYear && currentYear !== 'all') {
      matchConditions['studentData.currentYear'] = parseInt(currentYear);
    }
    
    // Filter by current semester
    if (currentSem && currentSem !== 'all') {
      matchConditions['studentData.currentSem'] = parseInt(currentSem);
    }
    
    // Add match stage if there are conditions
    if (Object.keys(matchConditions).length > 0) {
      pipeline.push({ $match: matchConditions });
    }

    // --- PAGINATION LOGIC START ---
    
    // Count total documents for filtered result
    const countPipeline = [...pipeline, { $count: "total" }];
    const countResult = await StudentFeeInstallment.aggregate(countPipeline);
    const totalInstallments = countResult.length > 0 ? countResult[0].total : 0;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    // Add sort, pagination, and projection stages
    pipeline.push(
      { $sort: { createdAt: -1 } },
      { $skip: skip },
      { $limit: parseInt(limit) },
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

    // --- PAGINATION LOGIC END ---
    
    console.log('Final pipeline with pagination:', JSON.stringify(pipeline, null, 2));
    
    const data = await StudentFeeInstallment.aggregate(pipeline);
    console.log('Aggregation result count:', data.length);
    console.log('=== END FEE INSTALLMENT FILTER DEBUG ===');

    // 🔹 AUDIT LOG: List Fetching (Fixed Module Name)
    try {
      await createAuditLog({
        userId: req.user._id,
        userName: req.user.name || "Unknown User",
        moduleName: "STUDENT FEE INSTALLMENT",
        actionPerformed: `Fetched installment plans list (Page: ${page})`,
        ipAddress: req.ip,
      });
    } catch (err) {
      console.error("Audit log failed:", err.message);
    }

    res.status(200).json({
      success: true,
      count: data.length,
      total: totalInstallments,
      page: parseInt(page),
      pages: Math.ceil(totalInstallments / parseInt(limit)),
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

    // 🔹 AUDIT LOG: View Details (Fixed Module Name)
    try {
      await createAuditLog({
        userId: req.user._id,
        userName: req.user.name || "Unknown User",
        moduleName: "STUDENT FEE INSTALLMENT",
        actionPerformed: `Viewed installment plan details for student: ${data.student_id?.full_name || 'N/A'}`,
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

// UPDATE INSTALLMENT PLAN - FIXED
export const updateInstallments = async (req, res) => {
  try {
    const { id } = req.params;
    
    // Check if body is empty
    if (!req.body || Object.keys(req.body).length === 0) {
      return res.status(400).json({ success: false, message: "No data provided for update" });
    }

    // findByIdAndUpdate with $set ensures only provided fields are touched
    const updated = await StudentFeeInstallment.findByIdAndUpdate(
      id,
      { $set: req.body },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Installment plan not found"
      });
    }

    // --- NEW: Fetch Student Name for Audit Log ---
    const studentDoc = await Student.findById(updated.student_id);
    const studentNameForLog = studentDoc ? studentDoc.full_name : updated.student_id;

    // 🔹 AUDIT LOG: Update Plan
    try {
      await createAuditLog({
        userId: req.user._id,
        userName: req.user.name || "Unknown User",
        moduleName: "STUDENT FEE INSTALLMENT",
        actionPerformed: `Updated installment plan for student: ${studentNameForLog}`,
        ipAddress: req.ip,
      });
    } catch (err) {
      console.error("Audit log failed:", err.message);
    }

    res.status(200).json({
      success: true,
      message: "Installments updated successfully",
      data: updated
    });

  } catch (error) {
    console.error("Update Controller Error:", error.message);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// DELETE INSTALLMENT PLANr
export const deleteInstallments = async (req, res) => {
  try {
    const deleted = await StudentFeeInstallment.findById(req.params.id);

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Installment plan not found"
      });
    }

    // --- NEW: Fetch Student Name before deleting for Audit Log ---
    const studentDoc = await Student.findById(deleted.student_id);
    const studentNameForLog = studentDoc ? studentDoc.full_name : deleted.student_id;

    await StudentFeeInstallment.findByIdAndDelete(req.params.id);

    // 🔹 AUDIT LOG: Deletion (Fixed Module Name)
    try {
      await createAuditLog({
        userId: req.user._id,
        userName: req.user.name || "Unknown User",
        moduleName: "STUDENT FEE INSTALLMENT",
        actionPerformed: `Deleted installment plan for student: ${studentNameForLog}`,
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