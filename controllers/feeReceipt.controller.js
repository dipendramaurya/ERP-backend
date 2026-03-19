import FeeReceipt from "../models/feeReceipt.model.js";
import Student from "../models/studentModel.js";
import { generateReceiptPDF } from "../services/receiptPdf.service.js";

// GENERATE RECEIPT NUMBER
const generateReceiptNo = async () => {
  const lastReceipt = await FeeReceipt.findOne().sort({ created_at: -1 });
  let nextNumber = 260131418092000;

  if (lastReceipt && lastReceipt.receipt_no) {
    nextNumber = parseInt(lastReceipt.receipt_no) + 1;
  }

  return nextNumber.toString();
};

// CREATE RECEIPT
export const createReceipt = async (req, res) => {
  try {
    const receiptNo = await generateReceiptNo();

    const receipt = await FeeReceipt.create({
      ...req.body,
      receipt_no: receiptNo,
    });

    res.status(201).json({
      success: true,
      message: "Receipt created successfully",
      data: receipt,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// GET ALL RECEIPTS
export const getAllReceipts = async (req, res) => {
  try {
    const receipts = await FeeReceipt.find()
      .populate({
        path: "student_id",
        populate: { path: "course_id" },
      })
      .populate("payment_id");

    res.json({
      success: true,
      data: receipts,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// GET RECEIPT BY ID
export const getReceiptById = async (req, res) => {
  try {
    const receipt = await FeeReceipt.findById(req.params.id)
      .populate({ path: "student_id", populate: { path: "course_id" } })
      .populate("payment_id");

    if (!receipt) {
      return res.status(404).json({
        success: false,
        message: "Receipt not found",
      });
    }

    res.json({
      success: true,
      data: receipt,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// REPRINT RECEIPT
export const reprintReceipt = async (req, res) => {
  try {
    const receipt = await FeeReceipt.findById(req.params.id);

    if (!receipt) {
      return res.status(404).json({
        success: false,
        message: "Receipt not found",
      });
    }

    receipt.reprint_count += 1;
    await receipt.save();

    res.json({
      success: true,
      message: "Receipt reprinted",
      data: receipt,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// REQUEST CORRECTION
export const requestCorrection = async (req, res) => {
  try {
    const receipt = await FeeReceipt.findById(req.params.id);

    if (!receipt) {
      return res.status(404).json({
        success: false,
        message: "Receipt not found",
      });
    }

    receipt.correction_requested = true;
    await receipt.save();

    res.json({
      success: true,
      message: "Correction requested",
      data: receipt,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// CANCEL RECEIPT
export const cancelReceipt = async (req, res) => {
  try {
    const receipt = await FeeReceipt.findById(req.params.id);

    if (!receipt) {
      return res.status(404).json({
        success: false,
        message: "Receipt not found",
      });
    }

    receipt.receipt_status = "cancelled";
    await receipt.save();

    res.json({
      success: true,
      message: "Receipt cancelled",
      data: receipt,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// DOWNLOAD RECEIPT PDF
export const downloadReceiptPDF = async (req, res) => {
  try {
    const receipt = await FeeReceipt.findById(req.params.id)
      .populate({ path: "student_id", populate: { path: "course_id" } })
      .populate("payment_id");

    if (!receipt) {
      return res.status(404).json({
        success: false,
        message: "Receipt not found",
      });
    }

    generateReceiptPDF(receipt, res);
  } catch (error) {
    console.error("PDF Download Error:", error);
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }
};