const crypto = require("crypto");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const dns = require("dns").promises;

const UserModel = require("../model/userModel");
const PendingRegistrationModel = require("../model/pendingRegistrationModel");
const { sendVerificationEmail } = require("../services/emailService");
const { formatAuthUser } = require("../utils/userFormatter");
const {
  normalizeMobileNumber,
  validateSimMobileNumber,
  isValidMobileNumber,
} = require("../utils/phoneValidation");

// Helper to hash OTP using SHA-256
const hashOtp = (otp) => {
  return crypto.createHash("sha256").update(otp.toString().trim()).digest("hex");
};

// Helper: Basic email validation regex
const isValidEmail = (email) => {
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  return emailRegex.test(email);
};

// Helper: Verify that the email domain actually exists and has MX mail records
const verifyEmailDomain = async (email) => {
  try {
    const domain = email.split("@")[1]?.toLowerCase()?.trim();
    if (!domain || !domain.includes(".")) return false;

    // In unit test environment, bypass network DNS lookup
    if (process.env.NODE_ENV === "test") {
      return !domain.includes("fake") && !domain.includes("not-an-email");
    }

    const mxRecords = await dns.resolveMx(domain);
    return Boolean(mxRecords && mxRecords.length > 0);
  } catch (err) {
    return false;
  }
};

// Helper: Username / User ID validation (alphanumeric + underscores, 3-30 chars)
const isValidUserId = (userId) => {
  const userIdRegex = /^[a-zA-Z0-9_]{3,30}$/;
  return userIdRegex.test(userId);
};

// Helper: Build lookup variants with/without leading + for normalized mobile numbers
const getMobileLookupCandidates = (normalizedMobile) => {
  if (!normalizedMobile) return [];
  const digitsOnly = normalizedMobile.replace(/\D/g, "");
  return Array.from(
    new Set([normalizedMobile, digitsOnly, `+${digitsOnly}`].filter(Boolean))
  );
};

// Helper: Escape special regex characters for safe exact-match regex queries
const escapeRegex = (value) => {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

/**
 * 1. POST /auth/register
 * Validates details, checks duplicate username & email,
 * creates a pending registration, and sends 6-digit OTP to user's email.
 */
const register = async (req, res) => {
  const timestamp = new Date().toLocaleTimeString();
  try {
    const {
      fullName,
      userId,
      email,
      mobileNumber,
      phoneNumber,
      phone,
      mobile,
      password,
      confirmPassword,
    } = req.body;
    const rawMobileNumber = mobileNumber ?? phoneNumber ?? phone ?? mobile;
    console.log(
      `[AUTH] [${timestamp}] 📝 Registration request received for userId: "${userId}", email: "${email}", mobile: "${rawMobileNumber}"`
    );

    // 1. Mandatory field check
    if (!fullName || !userId || !email || !rawMobileNumber || !password) {
      return res.status(400).json({
        success: false,
        message: "Full Name, User ID, Email, Mobile Number, and Password are required.",
      });
    }

    const trimmedFullName = fullName.trim();
    const normalizedUserId = userId.trim().toLowerCase();
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedMobile = normalizeMobileNumber(rawMobileNumber);

    // 2. Validate User ID format
    if (!isValidUserId(normalizedUserId)) {
      return res.status(400).json({
        success: false,
        message: "User ID must be 3-30 characters long and contain only letters, numbers, and underscores.",
      });
    }

    // 3. Validate Mobile Number (original SIM-valid mobile number, max 10 local digits)
    const mobileCheck = validateSimMobileNumber(normalizedMobile);
    if (!mobileCheck.valid) {
      return res.status(400).json({
        success: false,
        message: mobileCheck.message,
      });
    }

    // 3. Validate Email format (throw "Email not found" if invalid)
    if (!isValidEmail(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message: "Email not found. Please enter a valid, original email address.",
      });
    }

    // 4. Verify that the email domain exists and can receive mail
    const isDomainValid = await verifyEmailDomain(normalizedEmail);
    if (!isDomainValid) {
      console.warn(`[AUTH] [${timestamp}] ❌ Original email domain not found for: ${normalizedEmail}`);
      return res.status(400).json({
        success: false,
        message: "Email not found. Please enter a valid, original email address with an existing domain.",
      });
    }

    // 4. Validate Password & Confirm Password
    if (confirmPassword && password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "Password and Confirm Password do not match.",
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters long.",
      });
    }

    // 5. Check if User ID, Email, or Mobile Number is already registered as an active verified user
    const mobileCandidates = getMobileLookupCandidates(normalizedMobile);
    const existingUser = await UserModel.findOne({
      $or: [
        { userId: normalizedUserId },
        { email: normalizedEmail },
        { mobileNumber: { $in: mobileCandidates } },
      ],
    });

    if (existingUser) {
      if (existingUser.userId === normalizedUserId) {
        return res.status(409).json({
          success: false,
          message: "User ID is already taken. Please choose a different User ID.",
        });
      }
      if (existingUser.email === normalizedEmail) {
        return res.status(409).json({
          success: false,
          message: "Email address is already registered. Please log in or use a different email.",
        });
      }
      if (mobileCandidates.includes(existingUser.mobileNumber)) {
        return res.status(409).json({
          success: false,
          message: "Mobile number is already registered. Please log in or use a different mobile number.",
        });
      }
    }

    // 6. Generate secure random 6-digit OTP
    const otp = crypto.randomInt(100000, 999999).toString();
    const otpHash = hashOtp(otp);

    // Hash password with bcrypt
    const hashedPassword = await bcrypt.hash(password, 10);

    // 7. Remove any previous pending registration for this email, userId, or mobile number
    await PendingRegistrationModel.deleteMany({
      $or: [
        { email: normalizedEmail },
        { userId: normalizedUserId },
        { mobileNumber: { $in: mobileCandidates } },
      ],
    });

    // 8. Create pending registration record
    const otpExpiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes expiration
    await PendingRegistrationModel.create({
      fullName: trimmedFullName,
      userId: normalizedUserId,
      email: normalizedEmail,
      mobileNumber: normalizedMobile,
      password: hashedPassword,
      otpHash,
      otpExpiresAt,
      attempts: 0,
      lastOtpSentAt: new Date(),
    });

    // 9. Send real email using Nodemailer
    await sendVerificationEmail(normalizedEmail, otp, trimmedFullName);

    console.log(
      `[AUTH] [${timestamp}] ✅ OTP sent successfully to ${normalizedEmail} for userId ${normalizedUserId}`
    );

    return res.status(201).json({
      success: true,
      message: "Registration initiated! A 6-digit verification code has been sent to your email.",
      email: normalizedEmail,
      userId: normalizedUserId,
      mobileNumber: normalizedMobile,
    });
  } catch (error) {
    console.error(`[AUTH] [${timestamp}] 🚨 Error during registration:`, error.message);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to process registration.",
    });
  }
};

/**
 * 2. POST /auth/verify-email
 * Verifies email OTP, activates account, and saves verified user to MongoDB.
 */
const verifyEmail = async (req, res) => {
  const timestamp = new Date().toLocaleTimeString();
  try {
    const { email, userId, otp } = req.body;
    console.log(`[AUTH] [${timestamp}] 🔐 Verification attempt for: ${email || userId}`);

    if ((!email && !userId) || !otp) {
      return res.status(400).json({
        success: false,
        message: "Email/User ID and 6-digit OTP are required.",
      });
    }

    const cleanOtp = otp.toString().trim();
    if (cleanOtp.length !== 6) {
      return res.status(400).json({
        success: false,
        message: "Verification code must be 6 digits.",
      });
    }

    const query = {};
    if (email) query.email = email.trim().toLowerCase();
    if (userId) query.userId = userId.trim().toLowerCase();

    // Find pending registration
    const pending = await PendingRegistrationModel.findOne(query);

    if (!pending) {
      return res.status(404).json({
        success: false,
        message: "No pending registration found or verification session has expired. Please register again.",
      });
    }

    // Check maximum incorrect attempts (max 5)
    if (pending.attempts >= 5) {
      return res.status(400).json({
        success: false,
        message: "Maximum verification attempts exceeded (5/5). Please request a new verification code.",
      });
    }

    // Check expiration (5 minutes)
    if (Date.now() > new Date(pending.otpExpiresAt).getTime()) {
      return res.status(400).json({
        success: false,
        message: "Verification code has expired. Please tap 'Resend Code' to get a new code.",
      });
    }

    // Verify OTP hash
    const inputHash = hashOtp(cleanOtp);
    if (inputHash !== pending.otpHash) {
      pending.attempts += 1;
      await pending.save();
      const remaining = 5 - pending.attempts;
      return res.status(400).json({
        success: false,
        message: `Invalid verification code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`,
      });
    }

    // OTP is valid! Check one final time for uniqueness in UserModel
    const mobileCandidates = getMobileLookupCandidates(pending.mobileNumber);
    const existingActive = await UserModel.findOne({
      $or: [
        { userId: pending.userId },
        { email: pending.email },
        ...(mobileCandidates.length ? [{ mobileNumber: { $in: mobileCandidates } }] : []),
      ],
    });
    if (existingActive) {
      await PendingRegistrationModel.deleteOne({ _id: pending._id });
      return res.status(409).json({
        success: false,
        message: "An active account with this User ID, Email, or Mobile Number already exists. Please log in.",
      });
    }

    // Create active verified user
    const newUser = await UserModel.create({
      fullName: pending.fullName,
      userId: pending.userId,
      email: pending.email,
      mobileNumber: pending.mobileNumber,
      password: pending.password,
      isEmailVerified: true,
    });

    // Remove pending record
    await PendingRegistrationModel.deleteOne({ _id: pending._id });

    // Generate JWT access token
    const jwtSecret = process.env.JWT_SECRET || "arpit123";
    const token = jwt.sign(
      {
        userId: newUser._id,
        id: newUser._id,
        username: newUser.userId,
        email: newUser.email,
        mobileNumber: newUser.mobileNumber,
        fullName: newUser.fullName,
        name: newUser.fullName,
      },
      jwtSecret,
      { expiresIn: "24h" }
    );

    console.log(
      `[AUTH] [${timestamp}] 🎉 Email verified and user activated: ${newUser.userId} (${newUser.email})`
    );

    return res.status(200).json({
      success: true,
      message: "Email verified successfully! Welcome to TAVRA.",
      token,
      user: formatAuthUser(newUser),
    });
  } catch (error) {
    console.error(`[AUTH] [${timestamp}] 🚨 Error during OTP verification:`, error.message);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to verify email.",
    });
  }
};

/**
 * 3. POST /auth/resend-otp
 * Resends verification OTP with 60-second cooldown and max attempt protection.
 */
const resendOtp = async (req, res) => {
  const timestamp = new Date().toLocaleTimeString();
  try {
    const { email, userId } = req.body;
    console.log(`[AUTH] [${timestamp}] 🔄 Resend OTP request for: ${email || userId}`);

    if (!email && !userId) {
      return res.status(400).json({
        success: false,
        message: "Email not found. Email or User ID is required to resend verification code.",
      });
    }

    if (email) {
      const sanitized = email.trim().toLowerCase();
      if (!isValidEmail(sanitized) || !(await verifyEmailDomain(sanitized))) {
        return res.status(400).json({
          success: false,
          message: "Email not found. Please enter a valid, original email address.",
        });
      }
    }

    const query = {};
    if (email) query.email = email.trim().toLowerCase();
    if (userId) query.userId = userId.trim().toLowerCase();

    const pending = await PendingRegistrationModel.findOne(query);

    if (!pending) {
      return res.status(404).json({
        success: false,
        message: "No pending registration found. Please register first.",
      });
    }

    // Enforce 60-second cooldown
    const now = Date.now();
    const lastSent = new Date(pending.lastOtpSentAt).getTime();
    const elapsedSeconds = Math.floor((now - lastSent) / 1000);

    if (elapsedSeconds < 60) {
      const waitTime = 60 - elapsedSeconds;
      return res.status(429).json({
        success: false,
        message: `Please wait ${waitTime} seconds before requesting a new verification code.`,
        retryAfter: waitTime,
      });
    }

    // Generate fresh 6-digit OTP
    const newOtp = crypto.randomInt(100000, 999999).toString();
    const newOtpHash = hashOtp(newOtp);

    // Update pending record
    pending.otpHash = newOtpHash;
    pending.otpExpiresAt = new Date(Date.now() + 5 * 60 * 1000); // New 5-minute expiry
    pending.attempts = 0; // Reset incorrect attempts counter
    pending.lastOtpSentAt = new Date();
    await pending.save();

    // Send real email via Nodemailer
    await sendVerificationEmail(pending.email, newOtp, pending.fullName);

    console.log(`[AUTH] [${timestamp}] ✅ New OTP resent to ${pending.email}`);

    return res.status(200).json({
      success: true,
      message: "A new verification code has been sent to your email address.",
    });
  } catch (error) {
    console.error(`[AUTH] [${timestamp}] 🚨 Error resending OTP:`, error.message);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to resend verification code.",
    });
  }
};

/**
 * 4. POST /auth/login
 * Users can log in using either:
 * - User ID / Username (userId) OR Mobile Number (mobileNumber)
 * - Password
 * Email Address is NOT allowed as the login field!
 */
const login = async (req, res) => {
  const timestamp = new Date().toLocaleTimeString();
  try {
    const {
      identifier: rawIdentifierField,
      userId,
      username,
      mobileNumber,
      mobile,
      phoneNumber,
      phone,
      password,
    } = req.body;
    const identifier = (
      rawIdentifierField ??
      userId ??
      username ??
      mobileNumber ??
      mobile ??
      phoneNumber ??
      phone ??
      ""
    )
      .toString()
      .trim();

    console.log(`[AUTH] [${timestamp}] 🔑 Login attempt for identifier: "${identifier}"`);

    // 1. Validate fields
    if (!identifier || !password) {
      return res.status(400).json({
        success: false,
        message: "User ID or Mobile Number and password are required.",
      });
    }

    // 2. Find user in UserModel by unique userId (case-insensitive) or mobileNumber
    const normalizedMobile = normalizeMobileNumber(identifier);
    const looksLikePhone = /^(\+?\d[\d\s\-()]*)$/.test(identifier);
    const mobileValidationInput =
      !normalizedMobile.startsWith("+") && /^91\d{10}$/.test(normalizedMobile)
        ? `+${normalizedMobile}`
        : normalizedMobile;

    if (looksLikePhone) {
      const mobileCheck = validateSimMobileNumber(mobileValidationInput);
      if (!mobileCheck.valid) {
        return res.status(400).json({
          success: false,
          message: mobileCheck.message,
        });
      }
    }

    const loginConditions = [
      { userId: { $regex: new RegExp(`^${escapeRegex(identifier)}$`, "i") } },
    ];
    if (isValidMobileNumber(mobileValidationInput)) {
      const mobileCandidates = getMobileLookupCandidates(mobileValidationInput);
      loginConditions.push({ mobileNumber: { $in: mobileCandidates } });
    }

    const user = await UserModel.findOne({ $or: loginConditions });

    if (!user) {
      console.warn(`[AUTH] [${timestamp}] ❌ Login failed: Identifier "${identifier}" not found`);
      return res.status(401).json({
        success: false,
        message: "Invalid User ID / Mobile Number or password.",
      });
    }

    // 3. Verify password using bcrypt.compare()
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      console.warn(`[AUTH] [${timestamp}] ❌ Login failed: Invalid password for "${identifier}"`);
      return res.status(401).json({
        success: false,
        message: "Invalid User ID / Mobile Number or password.",
      });
    }

    // 4. Check whether email is verified
    if (!user.isEmailVerified) {
      console.warn(`[AUTH] [${timestamp}] ⚠️ Login blocked: Email not verified for "${identifier}"`);
      return res.status(403).json({
        success: false,
        isEmailVerified: false,
        message: "Your email address is not verified. Please verify your email to log in.",
        email: user.email,
        userId: user.userId,
        mobileNumber: user.mobileNumber || null,
      });
    }

    // 5. Generate JWT token
    const jwtSecret = process.env.JWT_SECRET || "arpit123";
    const token = jwt.sign(
      {
        userId: user._id,
        id: user._id,
        username: user.userId,
        email: user.email,
        mobileNumber: user.mobileNumber || null,
        fullName: user.fullName || user.name,
        name: user.fullName || user.name,
      },
      jwtSecret,
      { expiresIn: "24h" }
    );

    console.log(`[AUTH] [${timestamp}] ✅ Login successful for userId: "${user.userId}" (ID: ${user._id})`);

    return res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      user: formatAuthUser(user),
    });
  } catch (error) {
    console.error(`[AUTH] [${timestamp}] 🚨 Server error during login:`, error.message);
    return res.status(500).json({
      success: false,
      message: "Server error during login",
      error: error.message,
    });
  }
};

/**
 * 5. GET /auth/me
 * Returns authenticated user details (protected by JWT middleware).
 */
const getMe = async (req, res) => {
  const timestamp = new Date().toLocaleTimeString();
  try {
    const currentUserId = req.user?.userId || req.user?.id;
    console.log(`[AUTH] [${timestamp}] 👤 Fetching profile for ID: ${currentUserId}`);

    const user = await UserModel.findById(currentUserId, { password: 0 });
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    return res.status(200).json({
      success: true,
      user: formatAuthUser(user),
    });
  } catch (error) {
    console.error(`[AUTH] [${timestamp}] 🚨 Error fetching profile:`, error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve user profile.",
      error: error.message,
    });
  }
};

/**
 * 6. POST /auth/check-user-id
 * Validates format and checks whether a User ID (Username) is already taken.
 */
const checkUserId = async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) {
      return res.status(400).json({
        success: false,
        available: false,
        message: "User ID is required.",
      });
    }

    const normalizedUserId = userId.toString().trim().toLowerCase();
    if (!isValidUserId(normalizedUserId)) {
      return res.status(400).json({
        success: false,
        available: false,
        message: "User ID must be 3-30 characters long and contain only letters, numbers, and underscores.",
      });
    }

    const existing = await UserModel.findOne({ userId: normalizedUserId });
    if (existing) {
      return res.status(409).json({
        success: false,
        available: false,
        message: "User ID is already taken. Please choose a different User ID.",
      });
    }

    return res.status(200).json({
      success: true,
      available: true,
      message: "User ID is available.",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      available: false,
      message: error.message || "Failed to check User ID.",
    });
  }
};

module.exports = {
  register,
  verifyEmail,
  resendOtp,
  login,
  getMe,
  checkUserId,
};
