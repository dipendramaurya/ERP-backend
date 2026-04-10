import AuditLog from "../models/auditLogModel.js";

/**
 * 🔹 CREATE AUDIT LOG
 * Filter added to prevent logging of GET/Fetch requests.
 */
export const createAuditLog = async ({
  userId,
  userName,
  moduleName,
  actionPerformed,
  ipAddress,
}) => {
  try {
    // 1. Action string ko lowercase mein convert karein check karne ke liye
    const action = actionPerformed ? actionPerformed.toLowerCase() : "";

    // 2. 🔹 GUARD CLAUSE: Agar action mein 'fetched', 'viewed', ya 'accessed' hai toh save na karein
    // Isse dashboard par "Fetched all students" jaise logs aane band ho jayenge.
    if (
      action.includes("fetched") || 
      action.includes("viewed") || 
      action.includes("accessed") ||
      action.includes("get all")
    ) {
      return null; 
    }

    // 3. Agar Edit, Delete ya Create action hai toh hi database mein save karein
    const log = await AuditLog.create({
      userId,    
      userName: userName || "Unknown User", 
      moduleName,
      actionPerformed,
      ipAddress: ipAddress || "0.0.0.0",
    });

    return log;
  } catch (error) {
    console.error("Audit Log Service Error:", error.message);
    throw error;
  }
};

/**
 * 🔹 GET ALL AUDIT LOGS (Updated with Pagination)
 * @param {Object} params - { page, limit }
 */
export const fetchAuditLogs = async ({ page = 1, limit = 50 } = {}) => {
  try {
    const skip = (page - 1) * limit;

    const total = await AuditLog.countDocuments();

    const data = await AuditLog.find()
      .populate("userId", "name email role") 
      .sort({ createdAt: -1 }) // Newest logs first
      .skip(skip)   
      .limit(limit); 

    const pages = Math.ceil(total / limit);

    return {
      success: true,
      data,
      total,
      pages,
      page
    };
  } catch (error) {
    console.error("Fetch Audit Logs Service Error:", error.message);
    throw error;
  }
};

/**
 * 🔹 GET SINGLE LOG BY ID
 */
export const fetchAuditLogById = async (id) => {
  try {
    return await AuditLog.findById(id).populate("userId", "name email role");
  } catch (error) {
    console.error("Fetch Single Log Error:", error.message);
    throw error;
  }
};