import Student from '../models/studentModel.js';
import StudentFeeInstallment from '../models/studentFeeInstallmentModel.js';
import SourceAttribution from '../models/studentSourceAttributionModel.js';
import User from '../models/userModel.js';

// Get dashboard statistics
const getDashboardStats = async (req, res) => {
  try {
    // Get total students count
    const totalStudents = await Student.countDocuments({ status: 'A' });
    
    // Get fee collection statistics
    const feeStats = await StudentFeeInstallment.aggregate([
      {
        $unwind: '$installments'
      },
      {
        $group: {
          _id: null,
          totalCollected: { $sum: '$installments.amount_paid' },
          totalPending: { 
            $sum: { 
              $subtract: ['$installments.amount_due', '$installments.amount_paid'] 
            } 
          },
          totalOverdue: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $lt: ['$installments.due_date', new Date()] },
                    { $gt: [{ $subtract: ['$installments.amount_due', '$installments.amount_paid'] }, 0] }
                  ]
                },
                { $subtract: ['$installments.amount_due', '$installments.amount_paid'] },
                0
              ]
            }
          }
        }
      }
    ]);

    // Get open conflicts count
    const openConflicts = await SourceAttribution.countDocuments({ 
      is_locked: false,
      secondary_source: { $exists: true, $ne: null }
    });

    // Calculate trends (compare with previous month)
    const lastMonth = new Date();
    lastMonth.setMonth(lastMonth.getMonth() - 1);
    
    const previousMonthStats = await StudentFeeInstallment.aggregate([
      {
        $match: {
          created_at: { $gte: lastMonth, $lt: new Date() }
        }
      },
      {
        $unwind: '$installments'
      },
      {
        $group: {
          _id: null,
          totalCollected: { $sum: '$installments.amount_paid' }
        }
      }
    ]);

    const currentMonthStats = await StudentFeeInstallment.aggregate([
      {
        $match: {
          created_at: { $gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1) }
        }
      },
      {
        $unwind: '$installments'
      },
      {
        $group: {
          _id: null,
          totalCollected: { $sum: '$installments.amount_paid' }
        }
      }
    ]);

    const stats = feeStats[0] || { totalCollected: 0, totalPending: 0, totalOverdue: 0 };
    const prevMonthCollected = previousMonthStats[0]?.totalCollected || 0;
    const currentMonthCollected = currentMonthStats[0]?.totalCollected || 0;

    // Calculate trends
    const studentTrend = totalStudents > 0 ? 12 : 0; // Mock trend for now
    const feeTrend = prevMonthCollected > 0 ? 
      Math.round(((currentMonthCollected - prevMonthCollected) / prevMonthCollected) * 100) : 8;
    const pendingTrend = stats.totalPending > 0 ? -5 : 0; // Mock trend
    const conflictTrend = openConflicts > 0 ? -3 : 0; // Mock trend

    res.json({
      success: true,
      data: {
        totalStudents: {
          value: totalStudents,
          trend: studentTrend
        },
        feesCollected: {
          value: stats.totalCollected,
          trend: feeTrend
        },
        pendingPayments: {
          value: stats.totalPending,
          trend: pendingTrend
        },
        openConflicts: {
          value: openConflicts,
          trend: conflictTrend
        }
      }
    });
  } catch (error) {
    console.error('Dashboard stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch dashboard statistics'
    });
  }
};

// Get fee collection data for pie chart
const getFeeCollectionData = async (req, res) => {
  try {
    const feeStats = await StudentFeeInstallment.aggregate([
      {
        $unwind: '$installments'
      },
      {
        $group: {
          _id: null,
          totalCollected: { $sum: '$installments.amount_paid' },
          totalPending: { 
            $sum: { 
              $subtract: ['$installments.amount_due', '$installments.amount_paid'] 
            } 
          },
          totalOverdue: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $lt: ['$installments.due_date', new Date()] },
                    { $gt: [{ $subtract: ['$installments.amount_due', '$installments.amount_paid'] }, 0] }
                  ]
                },
                { $subtract: ['$installments.amount_due', '$installments.amount_paid'] },
                0
              ]
            }
          }
        }
      }
    ]);

    const stats = feeStats[0] || { totalCollected: 0, totalPending: 0, totalOverdue: 0 };

    res.json({
      success: true,
      data: [
        { name: 'Collected', value: stats.totalCollected },
        { name: 'Pending', value: stats.totalPending },
        { name: 'Overdue', value: stats.totalOverdue }
      ]
    });
  } catch (error) {
    console.error('Fee collection data error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch fee collection data'
    });
  }
};

// --- FIX STARTS HERE ---
// Get monthly collection trend data
const getMonthlyCollectionData = async (req, res) => {
  try {
    const monthlyData = [];
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    
    // Loop back 6 months from the current date
    for (let i = 5; i >= 0; i--) {
      const now = new Date();
      // Har iteration mein i months piche jao taaki data sahi order mein aaye
      const targetMonthDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
      
      const startDate = new Date(targetMonthDate.getFullYear(), targetMonthDate.getMonth(), 1);
      const endDate = new Date(targetMonthDate.getFullYear(), targetMonthDate.getMonth() + 1, 0, 23, 59, 59);
      
      const monthlyStats = await StudentFeeInstallment.aggregate([
        {
          $match: {
            created_at: { $gte: startDate, $lt: endDate }
          }
        },
        {
          $unwind: '$installments'
        },
        {
          $group: {
            _id: null,
            collected: { $sum: '$installments.amount_paid' },
            target: { $sum: '$installments.amount_due' }
          }
        }
      ]);

      const collected = monthlyStats[0]?.collected || 0;
      // Target ko logically handle kiya, agar data nahi hai toh 0 ya koi base value
      const target = monthlyStats[0]?.target || 0; 

      monthlyData.push({
        // Dynamic month name based on targetMonthDate
        month: monthNames[targetMonthDate.getMonth()], 
        collected,
        target
      });
    }

    res.json({
      success: true,
      data: monthlyData
    });
  } catch (error) {
    console.error('Monthly collection data error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch monthly collection data'
    });
  }
};
// --- FIX ENDS HERE ---

export {
  getDashboardStats,
  getFeeCollectionData,
  getMonthlyCollectionData
};