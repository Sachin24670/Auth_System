import mongoose from "mongoose";

const resetTokenSchema = new mongoose.Schema({
  resetTokenHash: {
    type: String,
    required: true,
    trim: true,
  },
  email: {
    type: String,
    required: true,
    lowercase: true,
    trim: true,
  },createdAt:{
    type: Date,
    required: true
  },validTill: {
      type: Date,
      required: true,
    },
    usedAt: {
      type: Date,
      default: null,
    }},
  {
    timestamps: true,
  }
);

export default mongoose.model("ResetToken", resetTokenSchema);