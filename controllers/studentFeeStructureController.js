import StudentFeeStructure from "../models/studentFeeStructureModel.js";
import { createAuditLog } from "../services/auditLogService.js";


// CREATE FEE STRUCTURE
export const createFeeStructure = async (req, res) => {
  try {

    const data = req.body;

    data.gross_total =
      (data.course_fee || 0) +
      (data.admission_fee || 0) +
      (data.tuition_fee || 0) +
      (data.exam_fee || 0) +
      (data.hostel_fee || 0) +
      (data.transport_fee || 0) +
      (data.other_fee || 0);

    data.net_total =
      data.gross_total -
      (data.scholarship_amount || 0) -
      (data.concession_amount || 0);

    const feeStructure = new StudentFeeStructure(data);
    const savedData = await feeStructure.save();

    // AUDIT LOG
    try {
      await createAuditLog({
        userId: req.user._id,
        userName: req.user.name || "Unknown User",
        moduleName: "Student Fee Structure",
        actionPerformed: `Created fee structure for student ${req.body.student_id}`,
        ipAddress: req.ip
      });
    } catch (err) {
      console.error("Audit log failed:", err.message);
    }

    res.status(201).json({
      success: true,
      message: "Fee structure created",
      data: savedData
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


// GET ALL FEE STRUCTURES
export const getFeeStructures = async (req, res) => {
  try {

    const data = await StudentFeeStructure.find()
      .populate("student_id");

    // OPTIONAL AUDIT LOG
    try {
      await createAuditLog({
        userId: req.user._id,
        userName: req.user.name || "Unknown User",
        moduleName: "Student Fee Structure",
        actionPerformed: "Fetched all fee structures",
        ipAddress: req.ip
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
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


// GET SINGLE FEE STRUCTURE
export const getFeeStructureById = async (req, res) => {
  try {

    const data = await StudentFeeStructure.findById(req.params.id)
      .populate("student_id");

    if (!data) {
      return res.status(404).json({
        success: false,
        message: "Fee structure not found"
      });
    }

    // OPTIONAL AUDIT LOG
    try {
      await createAuditLog({
        userId: req.user._id,
        userName: req.user.name || "Unknown User",
        moduleName: "Student Fee Structure",
        actionPerformed: `Fetched fee structure ${req.params.id}`,
        ipAddress: req.ip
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


// UPDATE FEE STRUCTURE
export const updateFeeStructure = async (req, res) => {
  try {

    const data = req.body;

    data.gross_total =
      (data.course_fee || 0) +
      (data.admission_fee || 0) +
      (data.tuition_fee || 0) +
      (data.exam_fee || 0) +
      (data.hostel_fee || 0) +
      (data.transport_fee || 0) +
      (data.other_fee || 0);

    data.net_total =
      data.gross_total -
      (data.scholarship_amount || 0) -
      (data.concession_amount || 0);

    const updated = await StudentFeeStructure.findByIdAndUpdate(
      req.params.id,
      data,
      { new: true }
    );

    // AUDIT LOG
    try {
      await createAuditLog({
        userId: req.user._id,
        userName: req.user.name || "Unknown User",
        moduleName: "Student Fee Structure",
        actionPerformed: `Updated fee structure ${req.params.id}`,
        ipAddress: req.ip
      });
    } catch (err) {
      console.error("Audit log failed:", err.message);
    }

    res.status(200).json({
      success: true,
      message: "Fee structure updated",
      data: updated
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


// DELETE FEE STRUCTURE
export const deleteFeeStructure = async (req, res) => {
  try {

    const deleted = await StudentFeeStructure.findByIdAndDelete(req.params.id);

    // AUDIT LOG
    try {
      await createAuditLog({
        userId: req.user._id,
        userName: req.user.name || "Unknown User",
        moduleName: "Student Fee Structure",
        actionPerformed: `Deleted fee structure ${req.params.id}`,
        ipAddress: req.ip
      });
    } catch (err) {
      console.error("Audit log failed:", err.message);
    }

    res.status(200).json({
      success: true,
      message: "Fee structure deleted"
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};