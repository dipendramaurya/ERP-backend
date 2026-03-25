import StudentSourceAttribution from "../models/studentSourceAttributionModel.js";

// Get all unique sources for dropdown
export const getAllSources = async (req, res) => {
  try {
    const sources = await StudentSourceAttribution.aggregate([
      { $group: { _id: "$primary_source", name: { $first: "$primary_source" } } },
      { $sort: { name: 1 } }
    ]);
    
    res.status(200).json({ 
      success: true, 
      data: sources.map(s => ({ _id: s._id, name: s.name })) 
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
