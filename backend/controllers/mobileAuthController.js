const crypto = require("crypto");
const dns = require("dns").promises;
const jwt = require("jsonwebtoken");

const UserModel = require("../model/userModel");
const MobileOtpSessionModel = require("../model/mobileOtpSessionModel");
const { sendVerificationEmail } = require("../services/emailService");
const { formatAuthUser } = require("../utils/userFormatter");
const {
  normalizeMobileNumber,
  validateSimMobileNumber,
  isValidMobileNumber,
} = require("../utils/phoneValidation");

const OTP_EXPIRY_MS = 5 * 60 * 1000;
const RESEND_COOLDOWN_SECONDS = 60;
const MAX_OTP_ATTEMPTS = 5;

const hashOtp = (otp) => {
  return crypto.createHash("sha256").update(otp.toString().trim()).digest("hex");
};

const normalizeEmail = (value) => {
  if (value === undefined || value === null) return "";
  return value.toString().trim().toLowerCase();
};

const isValidEmail = (email) => {
  return /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email);
};

const verifyEmailDomain = async (email) => {
  try {
    const domain = email.split("@")[1]?.toLowerCase()?.trim();
    if (!domain || !domain.includes(".")) return false;

    if (process.env.NODE_ENV === "test") {
      return !domain.includes("fake") && !domain.includes("not-an-email");
    }

    const mxRecords = await dns.resolveMx(domain);
    return Boolean(mxRecords && mxRecords.length > 0);
  } catch {
    return false;
  }
};

const getMobileLookupCandidates = (normalizedMobile) => {
  if (!normalizedMobile) return [];
  const digitsOnly = normalizedMobile.replace(/\D/g, "");
  const candidates = new Set([normalizedMobile, digitsOnly, `+${digitsOnly}`]);

  // Match 10-digit local numbers with +91 / 91 / 0 variants
  if (digitsOnly.length === 10) {
    candidates.add(`91${digitsOnly}`);
    candidates.add(`+91${digitsOnly}`);
    candidates.add(`0${digitsOnly}`);
  } else if (digitsOnly.length === 11 && digitsOnly.startsWith("0")) {
    const local10 = digitsOnly.slice(1);
    candidates.add(local10);
    candidates.add(`91${local10}`);
    candidates.add(`+91${local10}`);
  } else if (digitsOnly.length === 12 && digitsOnly.startsWith("91")) {
    const local10 = digitsOnly.slice(2);
    candidates.add(local10);
    candidates.add(`0${local10}`);
  }

  return Array.from(candidates).filter(Boolean);
};

const generateUniqueUserId = async (fullName, mobileNumber) => {
  const nameSlug =
    (fullName || "user")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 14) || "user";
  const digits = mobileNumber.replace(/\D/g, "");
  const suffix = digits.slice(-4) || crypto.randomInt(1000, 9999).toString();
  const baseCandidate = `${nameSlug}_${suffix}`.slice(0, 30);

  const exists = await UserModel.exists({ userId: baseCandidate });
  if (!exists) return baseCandidate;

  for (let i = 0; i < 5; i += 1) {
    const rand = crypto.randomInt(100, 999);
    const candidate = `${nameSlug.slice(0, 10)}_${suffix}_${rand}`.slice(0, 30);
    const taken = await UserModel.exists({ userId: candidate });
    if (!taken) return candidate;
  }

  return `u_${digits.slice(-8)}_${Date.now().toString(36).slice(-4)}`.slice(
    0,
    30
  );
};

const signAccessToken = (user) => {
  const jwtSecret = process.env.JWT_SECRET || "arpit123";
  return jwt.sign(
    {
      userId: user._id,
      id: user._id,
      username: user.userId,
      email: user.email || null,
      mobileNumber: user.mobileNumber,
      fullName: user.fullName,
      name: user.fullName,
    },
    jwtSecret,
    { expiresIn: "7d" }
  );
};

/**
 * Enforces strict 1-to-1 Mobile Number <-> Email binding:
 * - Same existing mobile + Same existing email -> allowed (login & update fullName)
 * - New mobile + New email -> allowed (new user registration)
 * - Existing mobile + Different/new email -> rejected (409)
 * - New mobile + Existing email -> rejected (409)
 */
const validateAndBindMobileEmail = async (normalizedMobile, normalizedEmail) => {
  const candidates = getMobileLookupCandidates(normalizedMobile);
  const [existingByMobile, existingByEmail] = await Promise.all([
    UserModel.findOne({ mobileNumber: { $in: candidates } }).select(
      "_id fullName email mobileNumber"
    ),
    UserModel.findOne({ email: normalizedEmail }).select(
      "_id fullName email mobileNumber"
    ),
  ]);

  if (existingByMobile && !existingByEmail) {
    return {
      ok: false,
      status: 409,
      message:
        "This mobile number is already registered with a different email. Please enter your original email address.",
    };
  }

  if (!existingByMobile && existingByEmail) {
    return {
      ok: false,
      status: 409,
      message:
        "This email is already registered with another mobile number. Please use a new email address.",
    };
  }

  if (
    existingByMobile &&
    existingByEmail &&
    !existingByMobile._id.equals(existingByEmail._id)
  ) {
    return {
      ok: false,
      status: 409,
      message:
        "This mobile number and email belong to different accounts. Please use the same mobile number and email together.",
    };
  }

  return {
    ok: true,
    candidates,
    existingUser: existingByMobile || null,
  };
};

/**
 * 1. POST /mobile-auth/send-otp
 * Validates Full Name + Mobile Number + Email (with strict mobile+email binding),
 * creates/updates a MobileOtpSession, and dispatches a 6-digit OTP via Nodemailer.
 */
const sendOtp = async (req, res) => {
  const timestamp = new Date().toLocaleTimeString();
  try {
    const { fullName, mobileNumber, phoneNumber, phone, mobile, email } =
      req.body;
    const rawMobile = mobileNumber ?? phoneNumber ?? phone ?? mobile;
    const trimmedFullName = (fullName || "").toString().trim();
    const normalizedMobile = normalizeMobileNumber(rawMobile);
    const normalizedEmail = normalizeEmail(email);

    console.log(
      `[MOBILE AUTH] [${timestamp}] 📩 sendOtp request for mobile="${normalizedMobile}", email="${normalizedEmail}", fullName="${trimmedFullName}"`
    );

    if (trimmedFullName && trimmedFullName.length < 2) {
      return res.status(400).json({
        success: false,
        message: "Full Name must be at least 2 characters.",
      });
    }

    const mobileCheck = validateSimMobileNumber(normalizedMobile);
    if (!mobileCheck.valid) {
      return res.status(400).json({
        success: false,
        message: mobileCheck.message,
      });
    }

    if (!normalizedEmail || !isValidEmail(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address.",
      });
    }

    const hasValidDomain = await verifyEmailDomain(normalizedEmail);
    if (!hasValidDomain) {
      return res.status(400).json({
        success: false,
        message:
          "Email domain does not appear to accept mail. Please enter a valid email address.",
      });
    }

    const binding = await validateAndBindMobileEmail(
      normalizedMobile,
      normalizedEmail
    );
    if (!binding.ok) {
      return res.status(binding.status).json({
        success: false,
        message: binding.message,
      });
    }

    const { candidates, existingUser } = binding;

    const existingSession = await MobileOtpSessionModel.findOne({
      mobileNumber: { $in: candidates },
      email: normalizedEmail,
    }).sort({ createdAt: -1 });

    if (existingSession) {
      const elapsedSeconds = Math.floor(
        (Date.now() - new Date(existingSession.lastOtpSentAt).getTime()) / 1000
      );
      if (elapsedSeconds < RESEND_COOLDOWN_SECONDS) {
        const waitTime = RESEND_COOLDOWN_SECONDS - elapsedSeconds;
        return res.status(429).json({
          success: false,
          message: `Please wait ${waitTime} seconds before requesting a new OTP.`,
          retryAfter: waitTime,
        });
      }
    }

    const resolvedName =
      trimmedFullName || existingUser?.fullName || "TAVRA User";

    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpHash = hashOtp(otp);
    const otpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MS);

    await MobileOtpSessionModel.deleteMany({
      mobileNumber: { $in: candidates },
    });
    const createdSession = await MobileOtpSessionModel.create({
      mobileNumber: normalizedMobile,
      email: normalizedEmail,
      fullName: resolvedName,
      otpHash,
      otpExpiresAt,
      attempts: 0,
      lastOtpSentAt: new Date(),
    });

    try {
      await sendVerificationEmail(normalizedEmail, otp, resolvedName);
    } catch (emailErr) {
      await MobileOtpSessionModel.deleteOne({
        _id: createdSession._id,
      }).catch(() => {});
      return res.status(502).json({
        success: false,
        message:
          emailErr.message || "Failed to send OTP email. Please try again.",
      });
    }

    console.log(
      `[MOBILE AUTH] [${timestamp}] 📧 Email OTP dispatched to ${normalizedEmail} for ${normalizedMobile} (${resolvedName})`
    );

    return res.status(200).json({
      success: true,
      message: `OTP sent to ${normalizedEmail}.`,
      mobileNumber: normalizedMobile,
      email: normalizedEmail,
      isExistingUser: Boolean(existingUser),
    });
  } catch (error) {
    console.error(`[MOBILE AUTH] [${timestamp}] 🚨 sendOtp error:`, error.message);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to send OTP.",
    });
  }
};

/**
 * 2. POST /mobile-auth/verify-otp
 * Verifies 6-digit email OTP, enforces strict mobile+email binding,
 * updates fullName for returning user or creates new user, and returns JWT.
 */
const verifyOtp = async (req, res) => {
  const timestamp = new Date().toLocaleTimeString();
  try {
    const {
      mobileNumber,
      phoneNumber,
      phone,
      mobile,
      email,
      otp,
      fullName,
    } = req.body;
    const normalizedMobile = normalizeMobileNumber(
      mobileNumber ?? phoneNumber ?? phone ?? mobile
    );
    const normalizedEmail = normalizeEmail(email);
    const cleanOtp = (otp || "").toString().trim();

    const mobileCheck = validateSimMobileNumber(normalizedMobile);
    if (!mobileCheck.valid) {
      return res.status(400).json({
        success: false,
        message: mobileCheck.message,
      });
    }

    if (!normalizedEmail || !isValidEmail(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address.",
      });
    }

    if (!/^\d{6}$/.test(cleanOtp)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid 6-digit OTP.",
      });
    }

    const candidates = getMobileLookupCandidates(normalizedMobile);
    const session = await MobileOtpSessionModel.findOne({
      mobileNumber: { $in: candidates },
      email: normalizedEmail,
    }).sort({ createdAt: -1 });

    if (!session) {
      return res.status(404).json({
        success: false,
        message: "No active OTP request found. Please tap Send OTP first.",
      });
    }

    if (session.attempts >= MAX_OTP_ATTEMPTS) {
      return res.status(400).json({
        success: false,
        message:
          "Maximum OTP attempts exceeded (5/5). Please request a new OTP.",
      });
    }

    if (Date.now() > new Date(session.otpExpiresAt).getTime()) {
      return res.status(400).json({
        success: false,
        message: "OTP has expired. Please tap Resend OTP to get a new one.",
      });
    }

    const inputHash = hashOtp(cleanOtp);
    if (inputHash !== session.otpHash) {
      session.attempts += 1;
      await session.save();
      const remaining = MAX_OTP_ATTEMPTS - session.attempts;
      return res.status(400).json({
        success: false,
        message: `Invalid OTP code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`,
      });
    }

    const binding = await validateAndBindMobileEmail(
      normalizedMobile,
      normalizedEmail
    );
    if (!binding.ok) {
      return res.status(binding.status).json({
        success: false,
        message: binding.message,
      });
    }

    const resolvedName = (fullName || session.fullName || "TAVRA User")
      .toString()
      .trim();
    await MobileOtpSessionModel.deleteMany({
      mobileNumber: { $in: candidates },
    });

    let user = binding.existingUser
      ? await UserModel.findById(binding.existingUser._id)
      : null;
    const isExistingUser = Boolean(user);

    if (user) {
      const nameChanged = Boolean(resolvedName && resolvedName !== user.fullName);
      if (nameChanged) {
        user.fullName = resolvedName;
      }
      if (!user.email) {
        user.email = normalizedEmail;
      }
      user.isEmailVerified = true;
      user.isMobileVerified = true;
      await user.save();

      if (nameChanged) {
        const io = req.app?.get?.("io");
        if (io) {
          io.emit("user_profile_updated", {
            userId: user._id.toString(),
            fullName: user.fullName,
            name: user.fullName,
            avatarUrl: user.avatarUrl || null,
            about: user.about || "Hey there! I am using TAVRA.",
            showLastSeen: user.showLastSeen !== false,
          });
        }
      }
    } else {
      const generatedUserId = await generateUniqueUserId(
        resolvedName,
        session.mobileNumber
      );
      user = await UserModel.create({
        fullName: resolvedName,
        userId: generatedUserId,
        email: normalizedEmail,
        mobileNumber: session.mobileNumber,
        isEmailVerified: true,
        isMobileVerified: true,
        authMethod: "mobile",
      });
    }

    const token = signAccessToken(user);

    console.log(
      `[MOBILE AUTH] [${timestamp}] ✅ ${isExistingUser ? "Existing" : "New"} user verified: ${user.mobileNumber} / ${user.email} (@${user.userId})`
    );

    return res.status(200).json({
      success: true,
      message: isExistingUser
        ? "Welcome back to TAVRA!"
        : "Email verified! Welcome to TAVRA.",
      isExistingUser,
      token,
      user: formatAuthUser(user),
    });
  } catch (error) {
    console.error(`[MOBILE AUTH] [${timestamp}] 🚨 verifyOtp error:`, error.message);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to verify OTP.",
    });
  }
};

/**
 * 3. POST /mobile-auth/resend-otp
 * Resends a fresh 6-digit OTP to the user's email with 60s cooldown.
 */
const resendOtp = async (req, res) => {
  const timestamp = new Date().toLocaleTimeString();
  try {
    const { mobileNumber, phoneNumber, phone, mobile, email, fullName } =
      req.body;
    const normalizedMobile = normalizeMobileNumber(
      mobileNumber ?? phoneNumber ?? phone ?? mobile
    );
    const normalizedEmail = normalizeEmail(email);

    const mobileCheck = validateSimMobileNumber(normalizedMobile);
    if (!mobileCheck.valid) {
      return res.status(400).json({
        success: false,
        message: mobileCheck.message,
      });
    }

    if (!normalizedEmail || !isValidEmail(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address.",
      });
    }

    const binding = await validateAndBindMobileEmail(
      normalizedMobile,
      normalizedEmail
    );
    if (!binding.ok) {
      return res.status(binding.status).json({
        success: false,
        message: binding.message,
      });
    }

    const { candidates, existingUser } = binding;
    const session = await MobileOtpSessionModel.findOne({
      mobileNumber: { $in: candidates },
      email: normalizedEmail,
    }).sort({ createdAt: -1 });

    if (session) {
      const elapsedSeconds = Math.floor(
        (Date.now() - new Date(session.lastOtpSentAt).getTime()) / 1000
      );
      if (elapsedSeconds < RESEND_COOLDOWN_SECONDS) {
        const waitTime = RESEND_COOLDOWN_SECONDS - elapsedSeconds;
        return res.status(429).json({
          success: false,
          message: `Please wait ${waitTime} seconds before requesting another OTP.`,
          retryAfter: waitTime,
        });
      }
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpHash = hashOtp(otp);
    const otpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MS);
    const resolvedName = (
      fullName ||
      session?.fullName ||
      existingUser?.fullName ||
      "TAVRA User"
    )
      .toString()
      .trim();

    if (session) {
      session.fullName = resolvedName;
      session.otpHash = otpHash;
      session.otpExpiresAt = otpExpiresAt;
      session.attempts = 0;
      session.lastOtpSentAt = new Date();
      await session.save();
    } else {
      await MobileOtpSessionModel.create({
        mobileNumber: normalizedMobile,
        email: normalizedEmail,
        fullName: resolvedName,
        otpHash,
        otpExpiresAt,
        attempts: 0,
        lastOtpSentAt: new Date(),
      });
    }

    try {
      await sendVerificationEmail(normalizedEmail, otp, resolvedName);
    } catch (emailErr) {
      return res.status(502).json({
        success: false,
        message:
          emailErr.message || "Failed to resend OTP email. Please try again.",
      });
    }

    console.log(
      `[MOBILE AUTH] [${timestamp}] 🔄 Resent email OTP to ${normalizedEmail} for ${normalizedMobile}`
    );

    return res.status(200).json({
      success: true,
      message: `A new 6-digit OTP has been sent to ${normalizedEmail}.`,
      mobileNumber: normalizedMobile,
      email: normalizedEmail,
    });
  } catch (error) {
    console.error(`[MOBILE AUTH] [${timestamp}] 🚨 resendOtp error:`, error.message);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to resend OTP.",
    });
  }
};

module.exports = {
  sendOtp,
  verifyOtp,
  resendOtp,
};
