const express = require("express");
const rateLimit = require("express-rate-limit");

const {
  register,
  verifyEmail,
  resendOtp,
  login,
  getMe,
  checkUserId,
} = require("../controllers/authController");
const {
  sendOtp: sendDemoOtp,
  verifyOtp: verifyDemoOtp,
  resendOtp: resendDemoOtp,
} = require("../controllers/mobileAuthController");
const auth = require("../middleware/auth");

const authRoute = express.Router();

// General rate limiter for authentication routes: max 40 requests per 15 minutes per IP
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  message: {
    success: false,
    message:
      "Too many authentication attempts from this IP, please try again after 15 minutes.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Stricter rate limiter for OTP resend to prevent email flooding: max 6 requests per 10 minutes
const resendLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 6,
  message: {
    success: false,
    message:
      "Too many verification code requests. Please wait a few minutes before trying again.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// 0. POST /auth/check-user-id (check username availability)
authRoute.post("/check-user-id", checkUserId);

// 1. POST /auth/register
authRoute.post("/register", authLimiter, register);

// 2. POST /auth/verify-email
authRoute.post("/verify-email", authLimiter, verifyEmail);

// 3. POST /auth/resend-otp
authRoute.post("/resend-otp", resendLimiter, resendOtp);

// 4. POST /auth/login (login with User ID or Mobile Number and Password)
authRoute.post("/login", authLimiter, login);

// 5. GET /auth/me (authenticated user profile)
authRoute.get("/me", auth, getMe);

// 6. Demo Mobile Number OTP Authentication Endpoints
authRoute.post("/send-demo-otp", authLimiter, sendDemoOtp);
authRoute.post("/verify-demo-otp", authLimiter, verifyDemoOtp);
authRoute.post("/resend-demo-otp", resendLimiter, resendDemoOtp);

module.exports = authRoute;