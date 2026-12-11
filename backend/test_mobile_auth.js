// backend/test_mobile_auth.js
// Verification script for Mobile + Email OTP (Nodemailer) Authentication & Strict Binding Rules

process.env.NODE_ENV = "test";
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const assert = require("assert");
const mongoose = require("mongoose");

const connection = require("./config/db");
const UserModel = require("./model/userModel");
const MobileOtpSessionModel = require("./model/mobileOtpSessionModel");
const {
  sendOtp,
  verifyOtp,
  resendOtp,
} = require("./controllers/mobileAuthController");
const { getMe } = require("./controllers/authController");

function createMockReqRes(body = {}, headers = {}, params = {}) {
  const req = { body, headers, params, user: null, app: { get: () => null } };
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
  };

  return {
    req,
    res,
    getStatus: () => statusCode,
    getData: () => responseData,
  };
}

async function captureDispatchedOtp(fn) {
  let capturedOtp = "";
  const originalLog = console.log;
  console.log = (...args) => {
    const line = args.map((a) => String(a)).join(" ");
    const match = line.match(/VERIFICATION CODE:\s*(\d{6})/);
    if (match) {
      capturedOtp = match[1];
    }
    originalLog(...args);
  };
  try {
    await fn();
  } finally {
    console.log = originalLog;
  }
  return capturedOtp;
}

async function runTests() {
  const suffix = Date.now().toString().slice(-8);
  const mobile1 = `+9198${suffix}`;
  const mobile2 = `+9197${suffix}`;
  const email1 = `tavra.test1.${suffix}@gmail.com`;
  const email2 = `tavra.test2.${suffix}@gmail.com`;
  const emailOther = `tavra.other.${suffix}@gmail.com`;

  try {
    await connection();

    // 1. Reject invalid mobileNumber and invalid email
    {
      const badMobile = createMockReqRes({
        fullName: "Arpit",
        mobile: "12345",
        email: email1,
      });
      await sendOtp(badMobile.req, badMobile.res);
      assert.strictEqual(badMobile.getStatus(), 400);
      assert.strictEqual(badMobile.getData().success, false);

      // Reject >10 digit mobile numbers, non-SIM prefixes, landlines, and fake/dummy patterns
      const fakeOrNonSimNumbers = [
        "+9198250123456", // 11 digits
        "98250123456",    // 11 digits local
        "+915825012345",  // invalid Indian SIM prefix (starts with 5)
        "+911123456789",  // Delhi landline (FIXED_LINE)
        "+911800123456",  // Toll-free
        "+919999999999",  // all repeating digits
        "+919876543210",  // sequential dummy number
        "+919000000000",  // 8+ consecutive zeros
      ];
      for (const badNum of fakeOrNonSimNumbers) {
        const resCheck = createMockReqRes({
          fullName: "Arpit",
          mobile: badNum,
          email: email1,
        });
        await sendOtp(resCheck.req, resCheck.res);
        assert.strictEqual(resCheck.getStatus(), 400, `Expected 400 for ${badNum}`);
        assert.strictEqual(resCheck.getData().success, false, `Expected failure for ${badNum}`);
      }

      const badEmail = createMockReqRes({
        fullName: "Arpit",
        mobile: mobile1,
        email: "invalid-email",
      });
      await sendOtp(badEmail.req, badEmail.res);
      assert.strictEqual(badEmail.getStatus(), 400);
      assert.strictEqual(badEmail.getData().success, false);
      console.log("✅ PASS 1: Invalid mobile number and invalid email rejected (400)");
    }

    // 2. Send Email OTP for new mobile + new email -> dispatches via Nodemailer, hides OTP from JSON
    let otp1 = "";
    {
      const call = createMockReqRes({
        fullName: "Arpit Email Flow",
        mobile: mobile1,
        email: email1,
      });
      otp1 = await captureDispatchedOtp(() => sendOtp(call.req, call.res));
      assert.strictEqual(call.getStatus(), 200);
      assert.strictEqual(call.getData().success, true);
      assert.strictEqual(call.getData().demoOtp, undefined);
      assert.strictEqual(call.getData().devOtp, undefined);
      assert.ok(/^\d{6}$/.test(otp1));
      console.log(`✅ PASS 2: Email OTP dispatched via Nodemailer (${otp1}) & hidden from API response`);
    }

    // 3. Enforce 60-second cooldown on send & resend
    {
      const sendAgain = createMockReqRes({
        mobile: mobile1,
        email: email1,
      });
      await sendOtp(sendAgain.req, sendAgain.res);
      assert.strictEqual(sendAgain.getStatus(), 429);

      const resendCall = createMockReqRes({
        mobile: mobile1,
        email: email1,
      });
      await resendOtp(resendCall.req, resendCall.res);
      assert.strictEqual(resendCall.getStatus(), 429);
      assert.strictEqual(resendCall.getData().success, false);
      console.log("✅ PASS 3: 60-second cooldown enforced on send & resend (429)");
    }

    // 4. Reject incorrect OTP and increment attempts counter (hashed OTP)
    {
      const call = createMockReqRes({
        mobile: mobile1,
        email: email1,
        otp: "000000",
      });
      await verifyOtp(call.req, call.res);
      assert.strictEqual(call.getStatus(), 400);
      assert.strictEqual(call.getData().success, false);
      const session = await MobileOtpSessionModel.findOne({
        mobileNumber: mobile1,
        email: email1,
      });
      assert.strictEqual(session.attempts, 1);
      assert.notStrictEqual(session.otpHash, otp1);
      console.log("✅ PASS 4: Wrong OTP rejected, attempts incremented, OTP stored hashed");
    }

    // 5. Reject expired OTP
    {
      await MobileOtpSessionModel.updateOne(
        { mobileNumber: mobile1, email: email1 },
        { $set: { otpExpiresAt: new Date(Date.now() - 1000) } }
      );
      const call = createMockReqRes({
        mobile: mobile1,
        email: email1,
        otp: otp1,
      });
      await verifyOtp(call.req, call.res);
      assert.strictEqual(call.getStatus(), 400);
      assert.ok(call.getData().message.toLowerCase().includes("expired"));
      console.log("✅ PASS 5: Expired OTP rejected properly");
    }

    // 6. Resend Email OTP after cooldown -> invalidates old OTP
    let newOtp1 = "";
    {
      await MobileOtpSessionModel.updateOne(
        { mobileNumber: mobile1, email: email1 },
        { $set: { lastOtpSentAt: new Date(Date.now() - 65000) } }
      );
      const resendCall = createMockReqRes({
        mobile: mobile1,
        email: email1,
      });
      newOtp1 = await captureDispatchedOtp(() =>
        resendOtp(resendCall.req, resendCall.res)
      );
      assert.strictEqual(resendCall.getStatus(), 200);
      assert.ok(/^\d{6}$/.test(newOtp1));

      if (newOtp1 !== otp1) {
        const oldCheck = createMockReqRes({
          mobile: mobile1,
          email: email1,
          otp: otp1,
        });
        await verifyOtp(oldCheck.req, oldCheck.res);
        assert.strictEqual(oldCheck.getStatus(), 400);
      }
      console.log(`✅ PASS 6: Resend dispatched new OTP (${newOtp1}) & invalidated old OTP`);
    }

    // 7. Verify valid Email OTP -> creates new user with email + mobile, deletes session, issues JWT
    let firstUserId = "";
    let firstToken = "";
    {
      const call = createMockReqRes({
        mobile: mobile1,
        email: email1,
        otp: newOtp1,
      });
      await verifyOtp(call.req, call.res);
      assert.strictEqual(call.getStatus(), 200);
      assert.strictEqual(call.getData().success, true);
      assert.strictEqual(call.getData().isExistingUser, false);
      assert.ok(call.getData().token);
      assert.strictEqual(call.getData().user.mobileNumber, mobile1);
      assert.strictEqual(call.getData().user.email, email1);
      assert.strictEqual(call.getData().user.isEmailVerified, true);
      assert.strictEqual(call.getData().user.isMobileVerified, true);
      const leftover = await MobileOtpSessionModel.findOne({
        mobileNumber: mobile1,
      });
      assert.strictEqual(leftover, null);
      firstUserId = call.getData().user.id;
      firstToken = call.getData().token;
      console.log(`✅ PASS 7: New user created (${mobile1} / ${email1}), OTP session deleted, JWT issued`);
    }

    // 8. Strict Binding: Old mobile number + NEW/different email -> REJECTED (409)
    {
      const call = createMockReqRes({
        fullName: "Arpit Intruder",
        mobile: mobile1,
        email: emailOther,
      });
      await sendOtp(call.req, call.res);
      assert.strictEqual(call.getStatus(), 409);
      assert.strictEqual(call.getData().success, false);
      console.log("✅ PASS 8: Old mobile + new/different email strictly rejected (409)");
    }

    // 9. Strict Binding: NEW mobile number + EXISTING email -> REJECTED (409)
    {
      const call = createMockReqRes({
        fullName: "Arpit Second Number",
        mobile: mobile2,
        email: email1,
      });
      await sendOtp(call.req, call.res);
      assert.strictEqual(call.getStatus(), 409);
      assert.strictEqual(call.getData().success, false);
      console.log("✅ PASS 9: New mobile + existing email strictly rejected (409)");
    }

    // 10. Strict Binding: Same mobile (10-digit variant) + Same email + New fullName -> ALLOWED & updates fullName automatically
    {
      const local10 = mobile1.replace(/^\+91/, "");
      const sendCall = createMockReqRes({
        fullName: "Arpit Updated Name",
        mobile: local10,
        email: email1,
      });
      const reloginOtp = await captureDispatchedOtp(() =>
        sendOtp(sendCall.req, sendCall.res)
      );
      assert.strictEqual(sendCall.getStatus(), 200);
      assert.strictEqual(sendCall.getData().isExistingUser, true);

      const verifyCall = createMockReqRes({
        mobile: local10,
        email: email1,
        otp: reloginOtp,
        fullName: "Arpit Updated Name",
      });
      await verifyOtp(verifyCall.req, verifyCall.res);
      assert.strictEqual(verifyCall.getStatus(), 200);
      assert.strictEqual(verifyCall.getData().isExistingUser, true);
      assert.strictEqual(verifyCall.getData().user.id, firstUserId);
      assert.strictEqual(verifyCall.getData().user.fullName, "Arpit Updated Name");
      const dbCount = await UserModel.countDocuments({
        mobileNumber: { $in: [mobile1, local10] },
      });
      assert.strictEqual(dbCount, 1);
      console.log("✅ PASS 10: Same mobile + same email logged in, updated fullName in DB, zero duplicates");
    }

    // 11. Strict Binding: New mobile + New email -> ALLOWED & creates second user
    {
      const sendCall = createMockReqRes({
        fullName: "Second User",
        mobile: mobile2,
        email: email2,
      });
      const otp2 = await captureDispatchedOtp(() =>
        sendOtp(sendCall.req, sendCall.res)
      );
      assert.strictEqual(sendCall.getStatus(), 200);

      const verifyCall = createMockReqRes({
        mobile: mobile2,
        email: email2,
        otp: otp2,
        fullName: "Second User",
      });
      await verifyOtp(verifyCall.req, verifyCall.res);
      assert.strictEqual(verifyCall.getStatus(), 200);
      assert.strictEqual(verifyCall.getData().isExistingUser, false);
      assert.strictEqual(verifyCall.getData().user.email, email2);
      assert.strictEqual(verifyCall.getData().user.mobileNumber, mobile2);
      console.log("✅ PASS 11: New mobile + new email created second user cleanly");
    }

    // 12. /auth/me compatibility check with JWT
    {
      const jwt = require("jsonwebtoken");
      const decoded = jwt.verify(firstToken, process.env.JWT_SECRET || "arpit123");
      const { req, res, getStatus, getData } = createMockReqRes();
      req.user = decoded;
      await getMe(req, res);
      assert.strictEqual(getStatus(), 200);
      assert.strictEqual(getData().success, true);
      assert.strictEqual(getData().user.id, firstUserId);
      console.log("✅ PASS 12: /auth/me works seamlessly with mobile+email JWT");
    }

    console.log("\n🎉 ALL 12 MOBILE+EMAIL OTP AUTH TESTS PASSED!");
  } finally {
    await MobileOtpSessionModel.deleteMany({
      mobileNumber: { $in: [mobile1, mobile2] },
    }).catch(() => {});
    await UserModel.deleteMany({
      mobileNumber: { $in: [mobile1, mobile2] },
    }).catch(() => {});
    await mongoose.disconnect().catch(() => {});
    console.log("🧹 Cleaned up mobile+email OTP test records.");
  }
}

runTests().catch((err) => {
  console.error("❌ TEST FAILED:", err);
  process.exit(1);
});
