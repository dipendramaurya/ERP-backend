import StudentSourceAttribution from "../models/studentSourceAttributionModel.js";
import { createAuditLog } from "../services/auditLogService.js";

// 1. Fetch all unique primary source names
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

// 5. List all students with their attribution data (with filtering support)
export const getAllStudentsWithSource = async (req, res) => {
  try {
    const { search, source, course } = req.query;
    
    // Build filter object
    let filter = {};
    
    // Filter by source (primary_source)
    if (source && source !== 'all') {
      filter.primary_source = source;
    }
    
    // Search by source name (case-insensitive partial match)
    if (search && search.trim()) {
      filter.primary_source = { 
        $regex: search.trim(), 
        $options: 'i' 
      };
    }
    
    // Build the query
    let query = StudentSourceAttribution.find(filter);
    
    // If course filter is provided, we need to join with student data
    if (course && course !== 'all') {
      query = query.populate({
        path: 'student_id',
        match: { course_id: course },
        select: 'full_name email mobile admission_no course_id'
      });
    } else {
      query = query.populate("student_id", "full_name email mobile admission_no");
    }
    
    const data = await query.sort({ createdAt: -1 });
    
    // Filter out null student_id results when course filter doesn't match
    const filteredData = course && course !== 'all' 
      ? data.filter(item => item.student_id !== null)
      : data;
    
    res.status(200).json({ success: true, data: filteredData });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// 6. Filter student records by a specific source
export const getStudentsBySource = async (req, res) => {
  try {
    const { sourceName } = req.params;
    const students = await StudentSourceAttribution.find({ primary_source: sourceName })
      // FIX: Added specific fields for consistency
      .populate("student_id", "full_name email mobile admission_no");
    res.status(200).json({ success: true, data: students });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// --- Conflict Controllers ---

// 7. Get students with source conflicts (For Resolve Table)
export const getSourceDifference = async (req, res) => {
  try {
    const mismatches = await StudentSourceAttribution.find({
      is_locked: false, 
      $and: [
        { secondary_source: { $exists: true, $ne: null } },
        { $expr: { $ne: ["$primary_source", "$secondary_source"] } }
      ]
    })
    // FIX: Added explicit populate for full_name
    .populate("student_id", "full_name email admission_no");
    
    res.status(200).json({ success: true, data: mismatches });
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

/**
 * 9. Conflict Resolution (POST Logic)
 */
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
        finalized_by: req.user?._id, // Added optional chaining for safety
        finalized_at: new Date()
      },
      { new: true }
    ).populate("student_id", "full_name admission_no"); // Populating so frontend gets fresh data

    if (!updatedRecord) {
      return res.status(404).json({ success: false, message: "Attribution record not found" });
    }

    await createAuditLog({
      userId: req.user?._id,
      userName: req.user?.name,
      moduleName: "Source Attribution",
      actionPerformed: `Resolved source attribution conflict for ${updatedRecord.student_id?.full_name || 'student'} (${updatedRecord._id})`,
      ipAddress: req.ip,
    });

    res.status(200).json({ 
      success: true, 
      message: "Conflict resolved and source locked successfully",
      data: updatedRecord 
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};