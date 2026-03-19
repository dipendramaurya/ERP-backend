// middleware/auditLogMiddleware.js
import { createAuditLog } from "../services/auditLogService.js";

export const auditLogMiddleware = (moduleName, actionGenerator) => {
  return async (req, res, next) => {
    res.on("finish", async () => {
      try {
        await createAuditLog({
          userId: req.user?._id || null,
          userName: req.user?.name || "Unknown User",
          moduleName: moduleName,
          actionPerformed: actionGenerator(req, res),
          ipAddress: req.ip
        });
      } catch (error) {
        console.error("Audit Log Middleware Error:", error.message);
      }
    });

    next();
  };
};