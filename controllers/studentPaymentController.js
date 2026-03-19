// controllers/studentPaymentController.js
import StudentPayment from "../models/studentPaymentModel.js";
import StudentFeeInstallment from "../models/studentFeeInstallmentModel.js"; 
import { createAuditLog } from "../services/auditLogService.js";

// CREATE PAYMENT
export const createPayment = async (req, res) => {
  try {
    const { student_id, installment_id, amount } = req.body;

    // 1. Payment record save karein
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

    // Audit log (Non-blocking)
    createAuditLog({
      userId: req.user._id,
      userName: req.user.name || "Admin",
      moduleName: "Student Payment",
      actionPerformed: `Recorded payment of ₹${amount} for student ${student_id}`,
      ipAddress: req.ip,
    }).catch(err => console.error("Audit log failed:", err.message));

    res.status(201).json({
      success: true,
      message: "Payment recorded and ledger updated successfully",
      data: savedPayment,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// GET ALL PAYMENTS (Fixed for Frontend "N/A" issue)
export const getPayments = async (req, res) => {
  try {
    const payments = await StudentPayment.find()
      // Yahan humne full_name aur name dono add kar diye hain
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

    // Ledger Sync: If amount changed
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

    // REVERSE LEDGER logic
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