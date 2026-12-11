// backend/test_auth_system.js
// Automated verification script for the complete WhatsApp Authentication System

process.env.NODE_ENV = "test";
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const connection = require("./config/db");
const UserModel = require("./model/userModel");
const PendingRegistrationModel = require("./model/pendingRegistrationModel");
const {
  register,
  verifyEmail,
  resendOtp,
  login,
  getMe,
} = require("./controllers/authController");

// Helper to create mock Express req and res
function createMockReqRes(body = {}, headers = {}, params = {}) {
  const req = {
    body,
    headers,
    params,
    user: null,
  };

  let statusCode = 200;
  let responseData = null;

  const res = {
    status(code) {
      statusCode = code;
      return res;
    },
    json(data) {
      responseData = data;
      return res;
    },
    getStatusCode: () => statusCode,
    getData: () => responseData,
  };

  return { req, res };
}

async function runTestSuite() {
  console.log("==========================================================");
  console.log("   WHATSAPP CLONE AUTHENTICATION SYSTEM TEST SUITE");
  console.log("==========================================================\n");

  await connection();

  const testUserId = `test_user_${Date.now()}`;
  const testEmail = `${testUserId}@example.com`;
  const testMobileNumber = `+9198${Date.now().toString().slice(-8)}`;
  const testPassword = "Password123!";
  const testFullName = "Test Runner";

  try {
    // -----------------------------------------------------------
    // TEST 0: Missing & Invalid Mobile Number Validation
    // -----------------------------------------------------------
    console.log("▶ TEST 0a: Rejecting Missing Mobile Number...");
    {
      const { req, res } = createMockReqRes({
        fullName: testFullName,
        userId: testUserId,
        email: testEmail,
        password: testPassword,
        confirmPassword: testPassword,
      });
      await register(req, res);
      const data = res.getData();
      if (res.getStatusCode() === 400 && data.success === false) {
        console.log("  ✅ PASS: Missing mobile number correctly rejected (400)");
      } else {
        throw new Error(`TEST 0a Failed: ${JSON.stringify(data)}`);
      }
    }

    console.log("\n▶ TEST 0b: Rejecting Invalid Mobile Number...");
    {
      const { req, res } = createMockReqRes({
        fullName: testFullName,
        userId: testUserId,
        email: testEmail,
        mobileNumber: "12345",
        password: testPassword,
        confirmPassword: testPassword,
      });
      await register(req, res);
      const data = res.getData();
      if (res.getStatusCode() === 400 && data.success === false) {
        console.log("  ✅ PASS: Invalid mobile number correctly rejected (400)");
      } else {
        throw new Error(`TEST 0b Failed: ${JSON.stringify(data)}`);
      }
    }

    // -----------------------------------------------------------
    // TEST 1: Invalid email format
    // -----------------------------------------------------------
    console.log("\n▶ TEST 1: Rejecting Invalid Email Format...");
    {
      const { req, res } = createMockReqRes({
        fullName: testFullName,
        userId: testUserId,
        email: "not-an-email",
        mobileNumber: testMobileNumber,
        password: testPassword,
        confirmPassword: testPassword,
      });
      await register(req, res);
      const data = res.getData();
      if (res.getStatusCode() === 400 && data.success === false) {
        console.log("  ✅ PASS: Invalid email correctly rejected (400)");
      } else {
        throw new Error(`TEST 1 Failed: ${JSON.stringify(data)}`);
      }
    }

    // -----------------------------------------------------------
    // TEST 2: Password Mismatch
    // -----------------------------------------------------------
    console.log("\n▶ TEST 2: Password Mismatch Validation...");
    {
      const { req, res } = createMockReqRes({
        fullName: testFullName,
        userId: testUserId,
        email: testEmail,
        mobileNumber: testMobileNumber,
        password: testPassword,
        confirmPassword: "WrongConfirmPassword",
      });
      await register(req, res);
      const data = res.getData();
      if (res.getStatusCode() === 400 && data.success === false) {
        console.log("  ✅ PASS: Password mismatch correctly rejected (400)");
      } else {
        throw new Error(`TEST 2 Failed: ${JSON.stringify(data)}`);
      }
    }

    // -----------------------------------------------------------
    // TEST 3: Successful Registration & OTP Delivery
    // -----------------------------------------------------------
    console.log("\n▶ TEST 3: Successful Registration & OTP Delivery...");
    {
      const { req, res } = createMockReqRes({
        fullName: testFullName,
        userId: testUserId,
        email: testEmail,
        mobileNumber: testMobileNumber,
        password: testPassword,
        confirmPassword: testPassword,
      });
      await register(req, res);
      const data = res.getData();
      if (res.getStatusCode() === 201 && data.success === true) {
        console.log("  ✅ PASS: Registration initiated and OTP dispatched (201)");
      } else {
        throw new Error(`TEST 3 Failed: ${JSON.stringify(data)}`);
      }

      // Verify user is NOT saved in UserModel yet (unverified accounts must never be active)
      const userInDb = await UserModel.findOne({ userId: testUserId });
      if (!userInDb) {
        console.log("  ✅ PASS: User NOT saved in active UserModel before verification");
      } else {
        throw new Error("TEST 3 Failed: User was saved in UserModel before verification!");
      }

      // Verify pending registration exists
      const pending = await PendingRegistrationModel.findOne({ userId: testUserId });
      if (pending && pending.otpHash) {
        console.log("  ✅ PASS: Pending registration created with secure hashed OTP");
      } else {
        throw new Error("TEST 3 Failed: Pending registration missing or OTP not hashed");
      }
    }

    // -----------------------------------------------------------
    // TEST 4: Login Before Email Verification (Should be Rejected)
    // -----------------------------------------------------------
    console.log("\n▶ TEST 4: Login Before Email Verification...");
    {
      const { req, res } = createMockReqRes({
        userId: testUserId,
        password: testPassword,
      });
      await login(req, res);
      const data = res.getData();
      if (res.getStatusCode() === 401 || res.getStatusCode() === 403) {
        console.log("  ✅ PASS: Login denied for unverified user");
      } else {
        throw new Error(`TEST 4 Failed: Login allowed for unverified user! ${JSON.stringify(data)}`);
      }
    }

    // -----------------------------------------------------------
    // TEST 5: Incorrect OTP
    // -----------------------------------------------------------
    console.log("\n▶ TEST 5: Incorrect OTP Attempt & Attempt Counter...");
    {
      const { req, res } = createMockReqRes({
        userId: testUserId,
        otp: "000000",
      });
      await verifyEmail(req, res);
      const data = res.getData();
      if (res.getStatusCode() === 400 && data.success === false) {
        console.log(`  ✅ PASS: Incorrect OTP rejected (400) - Message: "${data.message}"`);
      } else {
        throw new Error(`TEST 5 Failed: ${JSON.stringify(data)}`);
      }

      const pending = await PendingRegistrationModel.findOne({ userId: testUserId });
      if (pending.attempts === 1) {
        console.log("  ✅ PASS: Incorrect attempts counter incremented to 1");
      } else {
        throw new Error(`TEST 5 Failed: Attempts was ${pending.attempts}, expected 1`);
      }
    }

    // -----------------------------------------------------------
    // TEST 6: Resend OTP Cooldown (60 seconds)
    // -----------------------------------------------------------
    console.log("\n▶ TEST 6: Resend OTP 60-Second Cooldown...");
    {
      const { req, res } = createMockReqRes({
        userId: testUserId,
      });
      await resendOtp(req, res);
      const data = res.getData();
      if (res.getStatusCode() === 429 && data.success === false) {
        console.log(`  ✅ PASS: Resend cooldown enforced (429) - Retry after: ${data.retryAfter}s`);
      } else {
        throw new Error(`TEST 6 Failed: ${JSON.stringify(data)}`);
      }
    }

    // -----------------------------------------------------------
    // TEST 7: Expired OTP
    // -----------------------------------------------------------
    console.log("\n▶ TEST 7: Expired OTP Handling...");
    {
      // Simulate expired OTP by setting otpExpiresAt in past
      await PendingRegistrationModel.updateOne(
        { userId: testUserId },
        { otpExpiresAt: new Date(Date.now() - 1000) }
      );

      const { req, res } = createMockReqRes({
        userId: testUserId,
        otp: "123456",
      });
      await verifyEmail(req, res);
      const data = res.getData();
      if (res.getStatusCode() === 400 && data.message.includes("expired")) {
        console.log(`  ✅ PASS: Expired OTP correctly rejected - Message: "${data.message}"`);
      } else {
        throw new Error(`TEST 7 Failed: ${JSON.stringify(data)}`);
      }
    }

    // -----------------------------------------------------------
    // TEST 8: Successful Email Verification
    // -----------------------------------------------------------
    console.log("\n▶ TEST 8: Successful Email Verification & Activation...");
    let authToken = null;
    {
      // Reset cooldown and generate fresh OTP
      await PendingRegistrationModel.updateOne(
        { userId: testUserId },
        {
          lastOtpSentAt: new Date(Date.now() - 70000), // bypass cooldown for testing
          otpExpiresAt: new Date(Date.now() + 300000),
          attempts: 0,
        }
      );

      // Trigger Resend
      const { req: resendReq, res: resendRes } = createMockReqRes({ userId: testUserId });
      await resendOtp(resendReq, resendRes);

      // Inspect pending record for actual otpHash, or simulate valid OTP
      const crypto = require("crypto");
      const knownOtp = "789123";
      const knownHash = crypto.createHash("sha256").update(knownOtp).digest("hex");
      await PendingRegistrationModel.updateOne(
        { userId: testUserId },
        { otpHash: knownHash, otpExpiresAt: new Date(Date.now() + 300000) }
      );

      const { req, res } = createMockReqRes({
        userId: testUserId,
        otp: knownOtp,
      });
      await verifyEmail(req, res);
      const data = res.getData();
      if (res.getStatusCode() === 200 && data.success === true && data.token) {
        authToken = data.token;
        console.log("  ✅ PASS: Email verified, active account saved to MongoDB, JWT returned");
      } else {
        throw new Error(`TEST 8 Failed: ${JSON.stringify(data)}`);
      }

      // Check UserModel
      const savedUser = await UserModel.findOne({ userId: testUserId });
      if (savedUser && savedUser.isEmailVerified === true) {
        console.log(`  ✅ PASS: Verified user active in MongoDB with isEmailVerified: true (ID: ${savedUser._id})`);
      } else {
        throw new Error("TEST 8 Failed: User not saved in MongoDB!");
      }

      // Check PendingRegistration was cleaned up
      const pendingLeft = await PendingRegistrationModel.findOne({ userId: testUserId });
      if (!pendingLeft) {
        console.log("  ✅ PASS: Pending registration cleaned up after activation");
      } else {
        throw new Error("TEST 8 Failed: Pending registration was not deleted!");
      }
    }

    // -----------------------------------------------------------
    // TEST 9: Duplicate Username (User ID) Prevention
    // -----------------------------------------------------------
    console.log("\n▶ TEST 9: Duplicate User ID Prevention...");
    {
      const { req, res } = createMockReqRes({
        fullName: "Another Person",
        userId: testUserId, // duplicate
        email: "different_email@example.com",
        mobileNumber: "9825012346",
        password: testPassword,
        confirmPassword: testPassword,
      });
      await register(req, res);
      const data = res.getData();
      if (res.getStatusCode() === 409 && data.success === false) {
        console.log(`  ✅ PASS: Duplicate User ID blocked (409) - "${data.message}"`);
      } else {
        throw new Error(`TEST 9 Failed: ${JSON.stringify(data)}`);
      }
    }

    // -----------------------------------------------------------
    // TEST 10: Duplicate Email Prevention
    // -----------------------------------------------------------
    console.log("\n▶ TEST 10: Duplicate Email Prevention...");
    {
      const { req, res } = createMockReqRes({
        fullName: "Another Person",
        userId: "different_user_id",
        email: testEmail, // duplicate
        mobileNumber: "9825012347",
        password: testPassword,
        confirmPassword: testPassword,
      });
      await register(req, res);
      const data = res.getData();
      if (res.getStatusCode() === 409 && data.success === false) {
        console.log(`  ✅ PASS: Duplicate Email blocked (409) - "${data.message}"`);
      } else {
        throw new Error(`TEST 10 Failed: ${JSON.stringify(data)}`);
      }
    }

    // -----------------------------------------------------------
    // TEST 10b: Duplicate Mobile Number Prevention
    // -----------------------------------------------------------
    console.log("\n▶ TEST 10b: Duplicate Mobile Number Prevention...");
    {
      const { req, res } = createMockReqRes({
        fullName: "Another Person",
        userId: "different_user_id_2",
        email: "another_email@example.com",
        mobileNumber: testMobileNumber, // duplicate
        password: testPassword,
        confirmPassword: testPassword,
      });
      await register(req, res);
      const data = res.getData();
      if (res.getStatusCode() === 409 && data.success === false) {
        console.log(`  ✅ PASS: Duplicate Mobile Number blocked (409) - "${data.message}"`);
      } else {
        throw new Error(`TEST 10b Failed: ${JSON.stringify(data)}`);
      }
    }

    // -----------------------------------------------------------
    // TEST 11: Login with User ID and Password
    // -----------------------------------------------------------
    console.log("\n▶ TEST 11: Login Using User ID and Password...");
    {
      const { req, res } = createMockReqRes({
        userId: testUserId,
        password: testPassword,
      });
      await login(req, res);
      const data = res.getData();
      if (res.getStatusCode() === 200 && data.success === true && data.token) {
        console.log(`  ✅ PASS: Login successful with User ID "${testUserId}" (200)`);
      } else {
        throw new Error(`TEST 11 Failed: ${JSON.stringify(data)}`);
      }
    }

    // -----------------------------------------------------------
    // TEST 11b: Login with Mobile Number (via mobileNumber and via userId field)
    // -----------------------------------------------------------
    console.log("\n▶ TEST 11b: Login Using Mobile Number and Password...");
    {
      const { req, res } = createMockReqRes({
        mobileNumber: testMobileNumber,
        password: testPassword,
      });
      await login(req, res);
      const data = res.getData();
      if (res.getStatusCode() === 200 && data.success === true && data.token && data.user?.mobileNumber === testMobileNumber) {
        console.log(`  ✅ PASS: Login successful via mobileNumber "${testMobileNumber}" (200)`);
      } else {
        throw new Error(`TEST 11b (mobileNumber) Failed: ${JSON.stringify(data)}`);
      }

      // Also verify passing mobile number in `userId` / `identifier` field without `+`
      const { req: req2, res: res2 } = createMockReqRes({
        userId: testMobileNumber.replace(/^\+/, ""),
        password: testPassword,
      });
      await login(req2, res2);
      const data2 = res2.getData();
      if (res2.getStatusCode() === 200 && data2.success === true && data2.token) {
        console.log(`  ✅ PASS: Login successful via identifier/userId field with mobile "${testMobileNumber.replace(/^\+/, "")}" (200)`);
      } else {
        throw new Error(`TEST 11b (identifier) Failed: ${JSON.stringify(data2)}`);
      }
    }

    // -----------------------------------------------------------
    // TEST 12: Login with Incorrect Password
    // -----------------------------------------------------------
    console.log("\n▶ TEST 12: Login with Incorrect Password...");
    {
      const { req, res } = createMockReqRes({
        userId: testUserId,
        password: "WrongPassword999!",
      });
      await login(req, res);
      const data = res.getData();
      if (res.getStatusCode() === 401 && data.success === false) {
        console.log(`  ✅ PASS: Incorrect password rejected (401) - "${data.message}"`);
      } else {
        throw new Error(`TEST 12 Failed: ${JSON.stringify(data)}`);
      }
    }

    // -----------------------------------------------------------
    // TEST 13: JWT Protected Route (GET /auth/me)
    // -----------------------------------------------------------
    console.log("\n▶ TEST 13: JWT Protected Route (/auth/me)...");
    {
      const decoded = jwt.verify(authToken, process.env.JWT_SECRET || "arpit123");
      const { req, res } = createMockReqRes();
      req.user = decoded;
      await getMe(req, res);
      const data = res.getData();
      if (res.getStatusCode() === 200 && data.success === true && data.user) {
        console.log(`  ✅ PASS: User profile returned securely for "${data.user.userId}" (Email: ${data.user.email})`);
      } else {
        throw new Error(`TEST 13 Failed: ${JSON.stringify(data)}`);
      }
    }

    // Clean up test user from MongoDB
    await UserModel.deleteOne({ userId: testUserId });
    console.log(`\n🧹 Cleaned up test user "${testUserId}" from database.`);

    console.log("\n==========================================================");
    console.log("   🎉 ALL 13 AUTHENTICATION TESTS PASSED PERFECTLY!");
    console.log("==========================================================");
  } catch (err) {
    console.error("\n❌ TEST SUITE FAILED:", err.message);
    process.exitCode = 1;
  } finally {
    await UserModel.deleteOne({ userId: testUserId }).catch(() => {});
    await PendingRegistrationModel.deleteOne({ userId: testUserId }).catch(() => {});
    await mongoose.connection.close();
    process.exit(process.exitCode || 0);
  }
}

runTestSuite();
