import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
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
      enum: ["Director", "principal", "AccountsHead", "AdmissionHead"],
      required: true,
    },

    otp: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true, // createdAt & updatedAt automatically ban jayenge
  }
);

export default mongoose.model("User", userSchema);