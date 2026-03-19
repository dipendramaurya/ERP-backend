import AuditLog from "../models/auditLogModel.js";

// CREATE AUDIT LOG
export const createAuditLog = async ({
  userId,
  userName,
  moduleName,
  actionPerformed,
  ipAddress,
}) => {
  try {
    const log = await AuditLog.create({
      userId,
      userName,
      moduleName,
      actionPerformed,
      ipAddress,
    });

    return log;
  } catch (error) {
    console.error("Audit Log Error:", error.message);
    throw error;
  }
};


// GET ALL AUDIT LOGS
export const fetchAuditLogs = async () => {
  return await AuditLog.find()
    .populate("userId", "name email")
    .sort({ createdAt: -1 });
};


// GET SINGLE LOG
export const fetchAuditLogById = async (id) => {
  return await AuditLog.findById(id).populate("userId", "name email");
};