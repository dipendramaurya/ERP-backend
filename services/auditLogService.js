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
      // Safety Fallback: Agar userName undefined hai toh "System/Unknown" save karein
      userName: userName || "Unknown User", 
      moduleName,
      actionPerformed,
      ipAddress: ipAddress || "0.0.0.0",
    });

    return log;
  } catch (error) {
    // Error handling for better debugging
    console.error("Audit Log Service Error:", error.message);
    throw error;
  }
};

// GET ALL AUDIT LOGS
export const fetchAuditLogs = async () => {
  // .populate check: Ensure 'name' is being fetched from User model
  return await AuditLog.find()
    .populate("userId", "name email role") 
    .sort({ createdAt: -1 });
};

// GET SINGLE LOG
export const fetchAuditLogById = async (id) => {
  return await AuditLog.findById(id).populate("userId", "name email role");
};