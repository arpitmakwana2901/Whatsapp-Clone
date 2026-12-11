const express = require("express");
const rateLimit = require("express-rate-limit");

const {
  sendOtp,
  verifyOtp,
  resendOtp,
} = require("../controllers/mobileAuthController");

const mobileAuthRoute = express.Router();

const mobileAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  message: {
    success: false,
    message:
      "Too many mobile authentication attempts from this IP, please try again after 15 minutes.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

const mobileResendLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 8,
  message: {
    success: false,
    message:
      "Too many OTP requests. Please wait a few minutes before trying again.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// 1. POST /mobile-auth/send-otp
mobileAuthRoute.post("/send-otp", mobileAuthLimiter, sendOtp);

// 2. POST /mobile-auth/verify-otp
mobileAuthRoute.post("/verify-otp", mobileAuthLimiter, verifyOtp);

// 3. POST /mobile-auth/resend-otp
mobileAuthRoute.post("/resend-otp", mobileResendLimiter, resendOtp);

module.exports = mobileAuthRoute;
