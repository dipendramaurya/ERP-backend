import Course from "../models/courseModel.js";

// CREATE COURSE
export const createCourse = async (req, res) => {
  try {
    const { course_name, duration, fees, department } = req.body;

    
    const prefix = course_name
      .toUpperCase()
      .replace(/\s+/g, "")
      .substring(0, 3);

    
    const lastCourse = await Course.findOne({
      course_code: { $regex: `^${prefix}` }
    }).sort({ createdAt: -1 });

    let newCourseCode = `${prefix}-001`;

    
    if (lastCourse) {
      const lastNumber = parseInt(lastCourse.course_code.split("-")[1]);
      const nextNumber = lastNumber + 1;

      newCourseCode = `${prefix}-${String(nextNumber).padStart(3, "0")}`;
    }

    // 4️⃣ Course create karo
    const course = await Course.create({
      course_name,
      course_code: newCourseCode,
      duration,
      fees,
      department
    });

    res.status(201).json({
      success: true,
      message: "Course created successfully",
      data: course
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// GET ALL COURSES
export const getCourses = async (req, res) => {
  try {
    const courses = await Course.find();

    res.status(200).json({
      success: true,
      count: courses.length,
      data: courses
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// GET COURSE BY ID
export const getCourseById = async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found"
      });
    }

    res.status(200).json({
      success: true,
      data: course
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// UPDATE COURSE
export const updateCourse = async (req, res) => {
  try {
    const course = await Course.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true }
    );

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found"
      });
    }

    res.status(200).json({
      success: true,
      message: "Course updated successfully",
      data: course
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// DELETE COURSE
export const deleteCourse = async (req, res) => {
  try {
    const course = await Course.findByIdAndDelete(req.params.id);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found"
      });
    }

    res.status(200).json({
      success: true,
      message: "Course deleted successfully"
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};