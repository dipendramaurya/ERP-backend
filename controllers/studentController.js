import Student from "../models/studentModel.js";
import Course from "../models/courseModel.js";
import StudentFeeInstallment from "../models/studentFeeInstallmentModel.js"; // Added for fee data
import FeeStructure from "../models/studentfeeStructureModel.js"; // Added for structure data
import { createAuditLog } from "../services/auditLogService.js";

// 🔹 Auto-generate student IDs
const generateAutoIds = async (courseId) => {
  const course = await Course.findById(courseId);
  const courseName = course?.course_name || "GEN";

  const lastStudent = await Student.findOne({
    admission_no: { $regex: `LBS/${courseName}` }
  }).sort({ created_at: -1 });

  let nextNumber = 120000;

  if (lastStudent && lastStudent.admission_no) {
    const parts = lastStudent.admission_no.split("/");
    const lastNumber = parseInt(parts[2], 10);
    if (!isNaN(lastNumber)) nextNumber = lastNumber + 1;
  } else {
    nextNumber = 120001;
  }

  return {
    student_id: `STU-${nextNumber}`,
    student_code: `LBS-${nextNumber}`,
    admission_no: `LBS/${courseName}/${nextNumber}`
  };
};

// 🔹 CREATE STUDENT
export const createStudent = async (req, res) => {
  try {
    const autoIds = await generateAutoIds(req.body.course_id);

    const student = new Student({
      ...req.body,
      ...autoIds
    });

    const savedStudent = await student.save();

    // 🔹 AUDIT LOG
    try {
      await createAuditLog({
        userId: req.user._id,
        userName: req.user.name || "Unknown User",
        moduleName: "Student",
        actionPerformed: `Created student ${savedStudent.full_name}`,
        ipAddress: req.ip,
      });
    } catch (err) {
      console.error("Audit log failed:", err.message);
    }

    res.status(201).json({
      success: true,
      message: "Student created successfully",
      data: savedStudent
    });
  } catch (error) {
    const isDuplicateKey = error.code === 11000;
    const message = isDuplicateKey
      ? "Duplicate value detected (student_code, student_id, or email already exists)."
      : error.message;

    res.status(500).json({
      success: false,
      message
    });
  }
};

// 🔹 GET ALL STUDENTS (WITH FILTERING)
export const getStudents = async (req, res) => {
  try {
    console.log('🔍 Student Filters Request:', req.query);
    const {
      course,
      session,
      currentYear,
      currentSem,
      search,
      page = 1,
      limit = 50
    } = req.query;

    console.log('🔍 Student Filters Request:', {
      course,
      session,
      currentYear,
      currentSem,
      search,
      page,
      limit
    });

    // Build filter object
    const filter = {};

    // Course filter
    if (course) {
      filter.course_id = course;
    }

    // Session filter
    if (session) {
      filter.session = session;
    }

    // Year filter
    if (currentYear) {
      filter.currentYear = parseInt(currentYear);
    }

    // Semester filter
    if (currentSem) {
      filter.currentSem = parseInt(currentSem);
    }

    // Search filter (name, email, contact)
    let searchFilter = {};
    if (search) {
      const searchRegex = new RegExp(search, 'i');
      searchFilter = {
        $or: [
          { full_name: searchRegex },
          { email: searchRegex },
          { phone_number: searchRegex },
          { father_mobile_number: searchRegex },
          { mother_mobile_number: searchRegex },
          { admission_no: searchRegex }
        ]
      };
    }

    // Combine filters
    const finalFilter = { ...filter, ...searchFilter };

    console.log('🔍 Final MongoDB Filter:', JSON.stringify(finalFilter, null, 2));

    // Pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Execute query with population and pagination
    const students = await Student.find(finalFilter)
      .populate("course_id", "course_name")
      .sort({ created_at: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    console.log('📊 Students Found:', students.length);

    // Get total count for pagination
    const totalStudents = await Student.countDocuments(finalFilter);

    res.status(200).json({
      success: true,
      count: students.length,
      total: totalStudents,
      page: parseInt(page),
      pages: Math.ceil(totalStudents / parseInt(limit)),
      data: students
    });
  } catch (error) {
    console.error('❌ Student Fetch Error:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// 🔹 GET STUDENT BY ID (Modified to include Fee & Installments)
export const getStudentById = async (req, res) => {
  try {
    console.log('🔍 Student ID Request:', req.params.id);
    // 1. Basic student info with course population
    const student = await Student.findById(req.params.id).populate("course_id");

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student not found"
      });
    }

    // 2. Fetch Fee Structure linked to this student's course
    const feeStructure = await FeeStructure.findOne({ course_id: student.course_id?._id });

    // 3. Fetch all installments for this student (Paid and Unpaid)
   // Add { status: { $ne: "paid" } } to filter for unpaid records only.
    const installments = await StudentFeeInstallment.find({ student_id: req.params.id, status: { $ne: "paid" } })
      .sort({ due_date: 1 });

    res.status(200).json({
      success: true,
      data: {
        ...student._doc, // Basic student fields
        fee_structure: feeStructure, // Added Fee Structure
        installments: installments // Added Installments Array
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// 🔹 UPDATE STUDENT
export const updateStudent = async (req, res) => {
  try {
    const student = await Student.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true
    });

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student not found"
      });
    }

    // 🔹 AUDIT LOG
    try {
      await createAuditLog({
        userId: req.user._id,
        userName: req.user.name || "Unknown User",
        moduleName: "Student",
        actionPerformed: `Updated student ${student.full_name}`,
        ipAddress: req.ip,
      });
    } catch (err) {
      console.error("Audit log failed:", err.message);
    }

    res.status(200).json({
      success: true,
      message: "Student updated successfully",
      data: student
    });
  } catch (error) {
    const isDuplicateKey = error.code === 11000;
    const message = isDuplicateKey
      ? "Duplicate value detected (student_code, student_id, or email already exists)."
      : error.message;

    res.status(500).json({
      success: false,
      message
    });
  }
};

// 🔹 DELETE STUDENT
export const deleteStudent = async (req, res) => {
  try {
    const student = await Student.findByIdAndDelete(req.params.id);

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student not found"
      });
    }

    // 🔹 AUDIT LOG
    try {
      await createAuditLog({
        userId: req.user._id,
        userName: req.user.name || "Unknown User",
        moduleName: "Student",
        actionPerformed: `Deleted student ${student.full_name}`,
        ipAddress: req.ip,
      });
    } catch (err) {
      console.error("Audit log failed:", err.message);
    }

    res.status(200).json({
      success: true,
      message: "Student deleted successfully"
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};