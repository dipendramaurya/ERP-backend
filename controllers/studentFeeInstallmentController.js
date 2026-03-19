// controllers/studentFeeInstallmentController.js
import StudentFeeInstallment from "../models/studentFeeInstallmentModel.js";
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

// GET ALL INSTALLMENT PLANS
export const getInstallments = async (req, res) => {
  try {
    const data = await StudentFeeInstallment.find()
      .populate("student_id", "full_name email admission_no session")
      .populate("fee_structure_id", "course_fee admission_fee tuition_fee exam_fee hostel_fee transport_fee other_fee gross_total scholarship_amount concession_amount net_total status");

    // Optional audit log
    try {
      await createAuditLog({
        userId: req.user._id,
        userName: req.user.name || "Unknown User",
        moduleName: "Student Fee Installment",
        actionPerformed: `Fetched all installment plans`,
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