const mongoose = require("mongoose");

const mobileOtpSessionSchema = new mongoose.Schema({
  mobileNumber: {
    type: String,
    required: true,
    trim: true,
    index: true,
  },
  email: {
    type: String,
    required: true,
    lowercase: true,
    trim: true,
    index: true,
  },
  fullName: {
    type: String,
    required: true,
    trim: true,
  },
  otpHash: {
    type: String,
    required: true,
  },
  otpExpiresAt: {
    type: Date,
    required: true,
  },
  attempts: {
    type: Number,
    default: 0,
  },
  lastOtpSentAt: {
    type: Date,
    default: Date.now,
  },
  createdAt: {
    type: Date,
    default: Date.now,
    expires: 900, // Automatically cleaned up after 15 minutes
  },
});

const MobileOtpSessionModel = mongoose.model(
  "MobileOtpSession",
  mobileOtpSessionSchema
);

module.exports = MobileOtpSessionModel;
