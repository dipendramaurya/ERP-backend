import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },

    password: {
      type: String,
      required: true,
    },
    phoneNumber: {
      type: String,
      required: true,
      trim: true,
    },
    role: {
      type: String,
      enum: ["Director", "AccountsHead", "AdmissionHead", "Management", "Admin"],
      required: true,
    },
    otp: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true, 
  }
);

export default mongoose.model("User", userSchema);