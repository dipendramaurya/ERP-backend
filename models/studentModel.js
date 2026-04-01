import mongoose from "mongoose";

const studentSchema = new mongoose.Schema(
  {
    student_id: {
      type: String,
      unique: true
    },

    student_code: {
      type: String,
      unique: true
    },

    admission_no: {
      type: String
    },

    enrollment_no: {
      type: String
    },

    full_name: {
      type: String,
      required: true
    },

    phone_number: {
      type: String,
      //required: [true, "Student mobile number is required"],
      match: [/^[0-9]{10}$/, "Please enter a valid 10-digit mobile number"]
    },

    father_name: {
      type: String
    },

    father_mobile_number: {
      type: String,
      match: [/^[0-9]{10}$/, "Please enter a valid 10-digit mobile number"]
    },

    mother_name: {
      type: String
    },

    mother_mobile_number: {
      type: String,
      match: [/^[0-9]{10}$/, "Please enter a valid 10-digit mobile number"]
    },

    email: {
      type: String,
      unique: true,
      lowercase: true,
    },

    dob: {
      type: Date
    },

    gender: {
      type: String,
      enum: ["Male", "Female", "Other"]
    },

    address: {
      type: String
    },

    city: {
      type: String
    },

    state: {
      type: String
    },

    pincode: {
      type: String
    },

    course_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course"
    },

    admission_date: {
      type: Date
    },
    
    session: {
      type: String,
      default: "2025-2026" ,
    },
    currentSem: {
      type: Number,
      default: 1
    },

    currentYear: {
      type: Number,
      default: 1
    },
    // ----------------------------------------------

    isHostelTaken: {
      type: Boolean,
      default: false
    },

    admission_status: {
      type: String,
      enum: ["pending", "confirmed", "cancelled"],
      default: "pending"
    },

    status: {
      type: String,
      enum: ["A", "N"], // A = Active, N = Not Active
      default: "A"
    },

    crm_converted_at: {
      type: Date
    },

    created_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User"
    },

    updated_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User"
    }
  },
  {
    timestamps: {
      createdAt: "created_at",
      updatedAt: "updated_at"
    }
  }
);

const Student = mongoose.model("Student", studentSchema);

export default Student;