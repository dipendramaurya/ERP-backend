import {
  fetchAuditLogs,
  fetchAuditLogById,
} from "../services/auditLogService.js";
import AuditLog from "../models/auditLogModel.js"; // Direct count ke liye model import kiya

// GET ALL LOGS (Updated with Pagination & Today Count)
export const getAuditLogs = async (req, res) => {
  try {
    // 1. Pagination parameters
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;

    // 2. Aaj ke total logs count karne ka logic
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    
    // Database se aaj ka total count nikalna (bina limit ke)
    const todayCount = await AuditLog.countDocuments({
      createdAt: { $gte: startOfToday }
    });

    // 3. Service call for paginated data
    const result = await fetchAuditLogs({ 
      page, 
      limit 
    });

    // 4. Response with todayCount
    res.status(200).json({
      success: true,
      count: result.data ? result.data.length : result.length,
      total: result.total || (result.data ? result.data.length : result.length),
      todayCount: todayCount, // Frontend ko batayega ki aaj total kitne hain (e.g. 297)
      page: page,
      pages: result.pages || Math.ceil((result.total || 1) / limit),
      data: result.data || result,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// GET SINGLE LOG
export const getAuditLogById = async (req, res) => {
  try {
    const log = await fetchAuditLogById(req.params.id);

    if (!log) {
      return res.status(404).json({
        success: false,
        message: "Audit log not found",
      });
    }

    res.status(200).json({
      success: true,
      data: log,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};