// controllers/auditLogController.js
import {
  fetchAuditLogs,
  fetchAuditLogById,
} from "../services/auditLogService.js";

// GET ALL LOGS
export const getAuditLogs = async (req, res) => {
  try {
    const logs = await fetchAuditLogs();

    res.status(200).json({
      success: true,
      count: logs.length,
      data: logs,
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