import StudentSourceAttribution from "../models/studentSourceAttributionModel.js";
import { createAuditLog } from "../services/auditLogService.js";

// 1. Fetch all unique primary source names (No pagination needed for dropdowns)
export const getUniqueSources = async (req, res) => {
  try {
    const sources = await StudentSourceAttribution.distinct("primary_source");
    res.status(200).json({ success: true, data: sources });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// 2. Get distribution count for each source
export const getSourceCounts = async (req, res) => {
  try {
    const counts = await StudentSourceAttribution.aggregate([
      { $group: { _id: "$primary_source", count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]);
    res.status(200).json({ success: true, data: counts });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// 3. Retrieve the single highest-performing source
export const getTopSource = async (req, res) => {
  try {
    const topSource = await StudentSourceAttribution.aggregate([
      { $group: { _id: "$primary_source", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 1 }
    ]);
    res.status(200).json({ success: true, data: topSource[0] || null });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// 4. Get the top five sources for analytics
export const getTopFiveSources = async (req, res) => {
  try {
    const topFive = await StudentSourceAttribution.aggregate([
      { $group: { _id: "$primary_source", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 5 }
    ]);
    res.status(200).json({ success: true, data: topFive });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// 5. List all students with their attribution data (WITH PAGINATION & FILTERING)
export const getAllStudentsWithSource = async (req, res) => {
  try {
    const { 
      search, 
      source, 
      course, 
      page = 1, 
      limit = 50 
    } = req.query;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    // Build filter object
    let filter = {};
    
    if (source && source !== 'all') {
      filter.primary_source = source;
    }
    
    if (search && search.trim()) {
      filter.primary_source = { 
        $regex: search.trim(), 
        $options: 'i' 
      };
    }
    
    // Dynamic Query for population
    let queryOptions = {
      path: 'student_id',
      select: 'full_name email mobile admission_no course_id'
    };

    if (course && course !== 'all') {
      queryOptions.match = { course_id: course };
    }

    // Execute query with pagination
    let data = await StudentSourceAttribution.find(filter)
      .populate(queryOptions)
      .sort({ createdAt: -1 });

    // Filter out null student_id (if course filter was applied)
    let filteredData = data.filter(item => item.student_id !== null);

    // Manual pagination after filtering nulls
    const total = filteredData.length;
    const paginatedData = filteredData.slice(skip, skip + parseInt(limit));

    // 🔹 ADDED AUDIT LOG HERE
    createAuditLog({
      userId: req.user?._id,
      userName: req.user?.name || "Admin",
      moduleName: "SOURCE ATTRIBUTION",
      actionPerformed: "Fetched student source attribution list",
      ipAddress: req.ip,
    }).catch(err => console.error("Audit log failed:", err.message));

    res.status(200).json({ 
      success: true, 
      count: paginatedData.length,
      total,
      page: parseInt(page),
      pages: Math.ceil(total / parseInt(limit)),
      data: paginatedData 
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// 6. Filter student records by a specific source
export const getStudentsBySource = async (req, res) => {
  try {
    const { sourceName } = req.params;
    const students = await StudentSourceAttribution.find({ primary_source: sourceName })
      .populate("student_id", "full_name email mobile admission_no");
    res.status(200).json({ success: true, data: students });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// --- Conflict Controllers ---

// 7. Get students with source conflicts (With Pagination)
export const getSourceDifference = async (req, res) => {
  try {
    const { page = 1, limit = 50 } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const conflictFilter = {
      is_locked: false, 
      $and: [
        { secondary_source: { $exists: true, $ne: null } },
        { $expr: { $ne: ["$primary_source", "$secondary_source"] } }
      ]
    };

    const mismatches = await StudentSourceAttribution.find(conflictFilter)
      .populate("student_id", "full_name email admission_no")
      .skip(skip)
      .limit(parseInt(limit))
      .sort({ createdAt: -1 });

    const total = await StudentSourceAttribution.countDocuments(conflictFilter);
    
    // 🔹 ADDED AUDIT LOG HERE
    createAuditLog({
      userId: req.user?._id,
      userName: req.user?.name || "Admin",
      moduleName: "SOURCE ATTRIBUTION",
      actionPerformed: "Viewed source attribution conflicts",
      ipAddress: req.ip,
    }).catch(err => console.error("Audit log failed:", err.message));

    res.status(200).json({ 
      success: true, 
      total,
      page: parseInt(page),
      pages: Math.ceil(total / parseInt(limit)),
      data: mismatches 
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// 8. Get total conflict count
export const getConflictCount = async (req, res) => {
  try {
    const count = await StudentSourceAttribution.countDocuments({
      is_locked: false,
      $and: [
        { secondary_source: { $exists: true, $ne: null } },
        { $expr: { $ne: ["$primary_source", "$secondary_source"] } }
      ]
    });
    res.status(200).json({ success: true, count });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// 9. Conflict Resolution
export const getConflictAttribution = async (req, res) => {
  try {
    const { 
      attributionId, 
      final_primary_source, 
      final_secondary_source, 
      evidence_note 
    } = req.body;

    const updatedRecord = await StudentSourceAttribution.findByIdAndUpdate(
      attributionId,
      {
        final_primary_source,
        final_secondary_source,
        evidence_note,
        attribution_status: "finalized",
        is_locked: true, 
        locked_at: new Date(),
        finalized_by: req.user?._id,
        finalized_at: new Date()
      },
      { new: true }
    ).populate("student_id", "full_name admission_no");

    if (!updatedRecord) {
      return res.status(404).json({ success: false, message: "Attribution record not found" });
    }

    // 🔹 UPDATED MODULE NAME FOR CONSISTENCY
    createAuditLog({
      userId: req.user?._id,
      userName: req.user?.name,
      moduleName: "SOURCE ATTRIBUTION",
      actionPerformed: `Resolved source attribution conflict for ${updatedRecord.student_id?.full_name || 'student'}`,
      ipAddress: req.ip,
    }).catch(err => console.error("Audit log failed:", err.message));

    res.status(200).json({ 
      success: true, 
      message: "Conflict resolved successfully",
      data: updatedRecord 
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};