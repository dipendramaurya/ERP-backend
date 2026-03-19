import mongoose from "mongoose";

const courseSchema = new mongoose.Schema({
  course_name: {
    type: String,
    required: true
  },
  course_code: {
    type: String,
    required: true,
    unique: true
  },
  duration: {
    type: String,
    required: true
  },
  fees: {
    type: Number,
    required: true
  },
  department: {
    type: String,
    required: true
  }
}, { timestamps: true });

export default mongoose.model("Course", courseSchema);