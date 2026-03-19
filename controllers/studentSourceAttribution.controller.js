import StudentSourceAttribution from "../models/studentSourceAttributionModel.js";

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

// 5. List all students with their attribution data
export const getAllStudentsWithSource = async (req, res) => {
  try {
    const data = await StudentSourceAttribution.find()
      .populate("student_id", "full_name email father_mobile_number mother_mobile_number") 
      .sort({ createdAt: -1 });
    res.status(200).json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// 6. Filter student records by a specific source
export const getStudentsBySource = async (req, res) => {
  try {
    const { sourceName } = req.params;
    const students = await StudentSourceAttribution.find({ primary_source: sourceName })
      .populate("student_id");
    res.status(200).json({ success: true, data: students });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// --- Conflict Controllers ---

// 7. Identify mismatches between Primary and Secondary sources
export const getSourceDifference = async (req, res) => {
  try {
    const mismatches = await StudentSourceAttribution.find({
      $and: [
        { secondary_source: { $exists: true, $ne: null } },
        { $expr: { $ne: ["$primary_source", "$secondary_source"] } }
      ]
    }).populate("student_id");
    
    res.status(200).json({ success: true, data: mismatches });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// 8. Get the total count of students with source conflicts
export const getConflictCount = async (req, res) => {
  try {
    const count = await StudentSourceAttribution.countDocuments({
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
 * 9. Detailed report on lead shifts (Attribution Conflict Report)
 * Updated to POST to support body filters like date range.
 */
export const getConflictAttribution = async (req, res) => {
  try {
    const { startDate, endDate } = req.body;

    // Filter build kar rahe hain date ke liye agar provide ki gayi ho
    let dateFilter = {};
    if (startDate && endDate) {
      dateFilter = {
        createdAt: {
          $gte: new Date(startDate),
          $lte: new Date(endDate)
        }
      };
    }

    const report = await StudentSourceAttribution.aggregate([
      { 
        $match: { 
          ...dateFilter,
          $expr: { $ne: ["$primary_source", "$secondary_source"] },
          secondary_source: { $ne: null }
        } 
      },
      {
        $group: {
          _id: { from: "$primary_source", to: "$secondary_source" },
          total_students: { $sum: 1 }
        }
      },
      {
        $project: {
          _id: 0,
          original_source: "$_id.from",
          conversion_source: "$_id.to",
          student_count: "$total_students"
        }
      },
      { $sort: { student_count: -1 } }
    ]);

    res.status(200).json({ 
      success: true, 
      filters_applied: { startDate, endDate },
      data: report 
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};