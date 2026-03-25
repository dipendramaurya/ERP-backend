import StudentFeeInstallment from "../models/studentFeeInstallmentModel.js";
import Student from "../models/studentModel.js";
import StudentFeeStructure from "../models/studentFeeStructureModel.js";

// Get all pending payments (installments with due dates before current date)
export const getPendingPayments = async (req, res) => {
  try {
    const currentDate = new Date();
    
    // Find all fee installments with due dates before today and status not 'paid'
    const pendingInstallments = await StudentFeeInstallment.find({
      'installments.due_date': { $lt: currentDate },
      'installments.status': { $ne: 'paid' }
    })
    .populate({
      path: 'student_id',
      select: '_id full_name email',
      populate: {
        path: 'course_id',
        select: '_id course_name'
      }
    })
    .populate({
      path: 'fee_structure_id', 
      select: '_id total_fee uniform_fees isUniformFeesPaid'
    });

    console.log('Raw query results:', {
      totalDocuments: pendingInstallments.length,
      sampleDocument: pendingInstallments[0] ? {
        student_id: pendingInstallments[0].student_id,
        fee_structure_id: pendingInstallments[0].fee_structure_id,
        studentData: pendingInstallments[0].student_id,
        installmentsCount: pendingInstallments[0].installments.length
      } : null
    });

    const pendingPayments = [];

    pendingInstallments.forEach(installmentDoc => {
      const student = installmentDoc.student_id;
      const feeStructure = installmentDoc.fee_structure_id;
      
      // Skip if student or fee structure is not found
      if (!student || !feeStructure) {
        console.log('Skipping document due to missing references:', {
          installmentId: installmentDoc._id,
          studentId: installmentDoc.student_id,
          feeStructureId: installmentDoc.fee_structure_id
        });
        return;
      }

      // Add uniform fees as separate entry if not paid
      if (!feeStructure.isUniformFeesPaid) {
        // Get the first installment due date
        const firstInstallment = installmentDoc.installments.find(inst => inst.installment_no === 1);
        const dueDate = firstInstallment ? firstInstallment.due_date : new Date().toISOString().split('T')[0];
        
        pendingPayments.push({
          _id: `uniform_${installmentDoc._id}`,
          installment_id: `uniform_${installmentDoc._id}`,
          student_id: student._id,
          student_name: student.full_name,
          student_email: student.email,
          course: student.course_id?.course_name || 'N/A',
          fee_structure_id: feeStructure._id,
          total_fee: feeStructure.uniform_fees || 6600,
          installment_no: 1,
          title: 'Uniform Fees',
          due_date: dueDate,
          amount_due: feeStructure.uniform_fees || 6600,
          amount_paid: 0,
          balance_amount: feeStructure.uniform_fees || 6600,
          status: 'pending',
          grace_date: null,
          days_overdue: firstInstallment ? Math.floor((currentDate - new Date(firstInstallment.due_date)) / (1000 * 60 * 60 * 24)) : 0,
          uniform_fees: feeStructure.uniform_fees || 6600,
          isUniformFeesPaid: false
        });
      }
      
      console.log('Processing student data:', {
        studentId: student._id,
        studentName: student.full_name,
        studentEmail: student.email,
        courseId: student.course_id,
        courseName: student.course_id?.course_name,
        courseObject: student.course_id
      });
      
      installmentDoc.installments.forEach(installment => {
        // Check if this installment is overdue and not paid
        if (new Date(installment.due_date) < currentDate && installment.status !== 'paid') {
          pendingPayments.push({
            _id: installmentDoc._id,
            installment_id: installment._id || `${installmentDoc._id}_${installment.installment_no}`,
            student_id: student._id,
            student_name: student.full_name,
            student_email: student.email,
            course: student.course_id?.course_name || 'N/A',
            fee_structure_id: feeStructure._id,
            total_fee: feeStructure.total_fee,
            installment_no: installment.installment_no,
            title: installment.title,
            due_date: installment.due_date,
            amount_due: installment.amount_due,
            amount_paid: installment.amount_paid,
            balance_amount: installment.balance_amount,
            status: installment.status,
            grace_date: installment.grace_date,
            days_overdue: Math.floor((currentDate - new Date(installment.due_date)) / (1000 * 60 * 60 * 24)),
            uniform_fees: feeStructure.uniform_fees || 6600,
            isUniformFeesPaid: feeStructure.isUniformFeesPaid || false
          });
          
          console.log('Created payment object:', {
            student_name: student.full_name,
            course: student.course_id?.course_name || 'N/A',
            installment_title: installment.title,
            due_date: installment.due_date
          });
        }
      });
    });

    // Sort by days overdue (descending) and then by due date (ascending)
    pendingPayments.sort((a, b) => {
      if (b.days_overdue !== a.days_overdue) {
        return b.days_overdue - a.days_overdue;
      }
      return new Date(a.due_date) - new Date(b.due_date);
    });

    res.status(200).json({
      success: true,
      data: pendingPayments,
      count: pendingPayments.length
    });
  } catch (error) {
    console.error("Error fetching pending payments:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch pending payments"
    });
  }
};

// Get pending payments summary statistics
export const getPendingPaymentsSummary = async (req, res) => {
  try {
    const currentDate = new Date();
    
    const pendingInstallments = await StudentFeeInstallment.find({
      'installments.due_date': { $lt: currentDate },
      'installments.status': { $ne: 'paid' }
    }).populate('student_id').populate({
      path: 'fee_structure_id',
      select: '_id total_fee uniform_fees isUniformFeesPaid'
    });

    let totalAmountDue = 0;
    let totalAmountPaid = 0;
    let totalBalance = 0;
    const overdueByDays = {};

    pendingInstallments.forEach(installmentDoc => {
      installmentDoc.installments.forEach(installment => {
        // Skip if student or fee structure is not found (already checked at document level)
        if (new Date(installment.due_date) < currentDate && installment.status !== 'paid') {
          totalAmountDue += installment.amount_due;
          totalAmountPaid += installment.amount_paid;
          totalBalance += installment.balance_amount;
          
          const daysOverdue = Math.floor((currentDate - new Date(installment.due_date)) / (1000 * 60 * 60 * 24));
          
          // Categorize by overdue periods
          if (daysOverdue <= 7) {
            overdueByDays['1-7 days'] = (overdueByDays['1-7 days'] || 0) + 1;
          } else if (daysOverdue <= 30) {
            overdueByDays['8-30 days'] = (overdueByDays['8-30 days'] || 0) + 1;
          } else if (daysOverdue <= 90) {
            overdueByDays['31-90 days'] = (overdueByDays['31-90 days'] || 0) + 1;
          } else {
            overdueByDays['90+ days'] = (overdueByDays['90+ days'] || 0) + 1;
          }
        }
      });
    });

    res.status(200).json({
      success: true,
      data: {
        totalPendingCount: Object.values(overdueByDays).reduce((sum, count) => sum + count, 0),
        totalAmountDue,
        totalAmountPaid,
        totalBalance,
        overdueByDays
      }
    });
  } catch (error) {
    console.error("Error fetching pending payments summary:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch pending payments summary"
    });
  }
};
