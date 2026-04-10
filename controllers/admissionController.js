import Student from "../models/studentModel.js";
import StudentFeeStructure from "../models/studentFeeStructureModel.js";
import StudentFeeInstallment from "../models/studentFeeInstallmentModel.js";
import StudentSourceAttribution from "../models/studentSourceAttributionModel.js";
import PendingPayment from "../models/pendingPaymentModel.js";
import Course from "../models/courseModel.js";
import { createAuditLog } from "../services/auditLogService.js";

export const createStudentAdmission = async (req, res) => {
  try {
    const {
      // Student Basic Info
      studentName,
      email,
      phone_number,
      course,
      fatherName,
      motherName,
      fatherNumber,
      motherNumber,
      gender,
      state,
      city,
      primarySource,
      secondarySource,
      dob,
      session,
      isHostelTaken,
      
      // Fee Structure
      totalCourseFees,
      collegeFees,
      universityFees,
      
      // Installment Details
      installments
    } = req.body;

    // Validate required fields
    if (!studentName || !email || !phone_number || !course || !gender || !state || !city || !primarySource) {
      return res.status(400).json({
        success: false,
        message: "Required fields are missing"
      });
    }

    // Check if email already exists
    const existingStudent = await Student.findOne({ email });
    if (existingStudent) {
      return res.status(400).json({
        success: false,
        message: "Student with this email already exists"
      });
    }

    // Get course details by name
    const courseDoc = await Course.findOne({ course_name: course });
    if (!courseDoc) {
      return res.status(400).json({
        success: false,
        message: "Course not found with the given name"
      });
    }

    // Generate unique student code and ID
    const studentCode = `LBS${Date.now().toString().slice(-6)}`;
    const studentId = `STU${Date.now().toString().slice(-8)}`;
    const admissionNo = `ADM${Date.now().toString().slice(-6)}`;

    // Create Student Record
    const student = new Student({
      student_id: studentId,
      student_code: studentCode,
      admission_no: admissionNo,
      enrollment_no: null,
      full_name: studentName,
      phone_number: phone_number,
      father_name: fatherName,
      father_mobile_number: fatherNumber,
      mother_name: motherName,
      mother_mobile_number: motherNumber,
      email: email.toLowerCase(),
      dob: dob ? new Date(dob) : null,
      gender: gender,
      address: "",
      city: city,
      state: state,
      pincode: "",
      course_id: courseDoc._id,
      admission_date: new Date(),
      session: session || "2025-2026",
      isHostelTaken: isHostelTaken || false,
      admission_status: "confirmed",
      status: "A",
      crm_converted_at: new Date(),
      created_by: req.user?._id,
      updated_by: req.user?._id
    });

    const savedStudent = await student.save();

    // Create Fee Structure
    const feeStructure = new StudentFeeStructure({
      student_id: savedStudent._id,
      course_fee: totalCourseFees || 0,
      admission_fee: collegeFees || 0,
      tuition_fee: universityFees || 0,
      exam_fee: 0,
      hostel_fee: 0,
      transport_fee: 0,
      other_fee: 0,
      gross_total: (totalCourseFees || 0) + (collegeFees || 0) + (universityFees || 0),
      scholarship_amount: 0,
      concession_amount: 0,
      net_total: (totalCourseFees || 0) + (collegeFees || 0) + (universityFees || 0),
      currency: "INR",
      status: "active",
      effective_from: new Date(),
      created_by: req.user?._id,
      updated_by: req.user?._id
    });

    const savedFeeStructure = await feeStructure.save();

    // Create Installments
    const installmentArray = installments.map((installment, index) => ({
      installment_no: index + 1,
      title: installment.title || `Installment ${index + 1}`,
      due_date: new Date(installment.dueDate),
      amount_due: installment.amount,
      amount_paid: 0,
      balance_amount: installment.amount,
      status: "pending",
      grace_date: installment.graceDate ? new Date(installment.graceDate) : null
    }));

    const feeInstallments = new StudentFeeInstallment({
      student_id: savedStudent._id,
      fee_structure_id: savedFeeStructure._id,
      installments: installmentArray,
      remarks: ""
    });

    let savedInstallments;
    try {
      savedInstallments = await feeInstallments.save();
      console.log("Installments saved:", savedInstallments._id);
    } catch (installmentError) {
      console.error("Error saving installments:", installmentError);
      throw installmentError;
    }

    // Helper function to get installment number
    const getInstallmentNumber = (index) => {
      const numbers = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th", "10th"];
      return numbers[index] || `${index + 1}th`;
    };

    // Create Pending Payments
    const pendingPayments = [];
    
    // 1. Installment-wise pending payments
    installments.forEach((installment, index) => {
      pendingPayments.push({
        student_id: savedStudent._id,
        due_amount: installment.amount,
        due_date: new Date(installment.dueDate),
        status: "pending",
        paymentType: "installment",
        title: `${getInstallmentNumber(index)} Semester Installment`,
        created_by: req.user?._id
      });
    });

    // 2. Hostel fees (if isHostelTaken is true)
    if (isHostelTaken) {
      const hostelFeePerInstallment = 25000;
      installments.forEach((installment, index) => {
        pendingPayments.push({
          student_id: savedStudent._id,
          due_amount: hostelFeePerInstallment,
          due_date: new Date(installment.dueDate),
          status: "pending",
          paymentType: "hostel",
          title: `${getInstallmentNumber(index)} Semester Hostel`,
          created_by: req.user?._id
        });
      });
    }

    // 3. One-time uniform fees (due date same as 1st installment)
    pendingPayments.push({
      student_id: savedStudent._id,
      due_amount: 6600,
      due_date: new Date(installments[0].dueDate),
      status: "pending",
      paymentType: "uniform",
      title: "Uniform Fees",
      created_by: req.user?._id
    });

    // 4. Library fees (every 2 installments)
    const libraryFeeAmount = 2000; // Fixed library fee amount
    const numberOfInstallments = installments.length;
    const libraryFeeCount = Math.ceil(numberOfInstallments / 2);
    
    for (let i = 0; i < libraryFeeCount; i++) {
      const installmentIndex = i * 2; // 0, 2, 4, etc.
      if (installmentIndex < installments.length) {
        pendingPayments.push({
          student_id: savedStudent._id,
          due_amount: libraryFeeAmount,
          due_date: new Date(installments[installmentIndex].dueDate),
          status: "pending",
          paymentType: "library",
          title: `${getInstallmentNumber(i)} Year Library`,
          created_by: req.user?._id
        });
      }
    }

    // Save all pending payments
    try {
      const savedPendingPayments = await PendingPayment.insertMany(pendingPayments);
      console.log("Pending payments created:", savedPendingPayments.length, "entries");
    } catch (pendingPaymentError) {
      console.error("Error creating pending payments:", pendingPaymentError);
      // Don't throw error, continue with admission process
    }

    // Create Source Attribution
    const sourceAttribution = new StudentSourceAttribution({
      student_id: savedStudent._id,
      primary_source: primarySource,
      secondary_source: secondarySource || null,
      referral_name: null,
      referral_mobile: null,
      referral_category: null,
      referral_code: `REF${Date.now().toString().slice(-6)}`,
      evidence_note: null,
      attribution_status: "draft",
      finalized_by: req.user?._id,
      finalized_at: new Date()
    });

    const savedAttribution = await sourceAttribution.save();

    // Create Audit Log
    try {
      await createAuditLog({
        userId: req.user?._id,
        userName: req.user?.name || "Unknown User",
        moduleName: "Student Admission",
        actionPerformed: `Created new student admission: ${studentName} (${studentCode})`,
        ipAddress: req.ip,
      });
    } catch (err) {
      console.error("Audit log failed:", err.message);
    }

    res.status(201).json({
      success: true,
      message: "Student admission created successfully",
      data: {
        student: savedStudent,
        feeStructure: savedFeeStructure,
        installments: savedInstallments,
        sourceAttribution: savedAttribution
      }
    });

  } catch (error) {
    console.error("Error creating student admission:", error);
    
    // Handle duplicate key errors
    if (error.code === 11000) {
      const duplicateField = Object.keys(error.keyPattern)[0];
      return res.status(400).json({
        success: false,
        message: `${duplicateField} already exists`
      });
    }

    res.status(500).json({
      success: false,
      message: error.message || "Failed to create student admission"
    });
  }
};

// Get admission statistics
export const getAdmissionStats = async (req, res) => {
  try {
    const totalStudents = await Student.countDocuments({ status: "A" });
    const pendingStudents = await Student.countDocuments({ admission_status: "pending" });
    const confirmedStudents = await Student.countDocuments({ admission_status: "confirmed" });
    
    // Current session stats
    const currentSession = "2025-2026";
    const currentSessionStudents = await Student.countDocuments({ session: currentSession });

    res.status(200).json({
      success: true,
      data: {
        totalStudents,
        pendingStudents,
        confirmedStudents,
        currentSessionStudents
      }
    });
  } catch (error) {
    console.error("Error fetching admission stats:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch admission statistics"
    });
  }
};
