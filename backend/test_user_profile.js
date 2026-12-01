// backend/test_user_profile.js
// Automated verification for User Profile, Avatars, Privacy & Real-Time Broadcast

process.env.NODE_ENV = "test";
const path = require("path");
const fs = require("fs");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const { io: ClientIO } = require("socket.io-client");

const connection = require("./config/db");
const UserModel = require("./model/userModel");

async function runProfileTests() {
  console.log("==========================================================");
  console.log("   USER PROFILE, AVATARS & PRIVACY TEST SUITE");
  console.log("==========================================================\n");

  await connection();

  const secret = process.env.JWT_SECRET || "arpit123";
  const serverUrl = "http://localhost:3690";
  const ts = Date.now();

  const alice = await UserModel.create({
    fullName: "Alice Original",
    userId: `alice_prof_${ts}`,
    email: `alice_prof_${ts}@example.com`,
    password: "Password123!",
    isEmailVerified: true,
  });

  const bob = await UserModel.create({
    fullName: "Bob Observer",
    userId: `bob_prof_${ts}`,
    email: `bob_prof_${ts}@example.com`,
    password: "Password123!",
    isEmailVerified: true,
  });

  const tokenAlice = jwt.sign(
    { userId: alice._id, id: alice._id, username: alice.userId, name: alice.fullName },
    secret,
    { expiresIn: "1h" }
  );
  const tokenBob = jwt.sign(
    { userId: bob._id, id: bob._id, username: bob.userId, name: bob.fullName },
    secret,
    { expiresIn: "1h" }
  );

  let uploadedAvatarPath = null;
  let socketBob;

  try {
    socketBob = ClientIO(serverUrl, { auth: { token: tokenBob }, transports: ["websocket"] });
    await new Promise((res, rej) => {
      socketBob.on("connect", res);
      socketBob.on("connect_error", rej);
    });

    // TEST 1: PATCH /user/profile with multipart avatar upload + fullName + about + privacy
    console.log("▶ TEST 1: PATCH /user/profile multipart avatar upload & Socket.IO broadcast...");
    const profileEventPromise = new Promise((res) => socketBob.once("user_profile_updated", res));

    const form = new FormData();
    form.append("avatar", new Blob(["fake-avatar-png"], { type: "image/png" }), "avatar.png");
    form.append("fullName", "Alice Aurora");
    form.append("about", "Shipping profile avatars!");
    form.append("showLastSeen", "false");
    form.append("showReadReceipts", "false");

    const patchRes = await fetch(`${serverUrl}/user/profile`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenAlice}` },
      body: form,
    });
    const patchJson = await patchRes.json();

    if (!patchRes.ok || !patchJson.success || !patchJson.user?.avatarUrl) {
      throw new Error(`PATCH /user/profile failed: ${patchRes.status} ${JSON.stringify(patchJson)}`);
    }
    uploadedAvatarPath = path.join(__dirname, patchJson.user.avatarUrl.replace(/^\//, ""));

    const broadcast = await profileEventPromise;
    if (
      broadcast.userId !== alice._id.toString() ||
      broadcast.fullName !== "Alice Aurora" ||
      broadcast.about !== "Shipping profile avatars!" ||
      broadcast.showLastSeen !== false ||
      broadcast.isOnline !== false
    ) {
      throw new Error(`Unexpected profile broadcast: ${JSON.stringify(broadcast)}`);
    }
    console.log(`  ✅ PASS: Updated profile & broadcast avatar ${patchJson.user.avatarUrl}`);

    // TEST 2: GET /user & GET /user/:id/status respect privacy + expose avatar & about
    console.log("\n▶ TEST 2: GET /user & GET /user/:id/status include avatar/about & hide lastSeen...");
    const statusRes = await fetch(`${serverUrl}/user/${alice._id}/status`);
    const statusJson = await statusRes.json();
    if (
      !statusJson.success ||
      statusJson.data.avatarUrl !== patchJson.user.avatarUrl ||
      statusJson.data.about !== "Shipping profile avatars!" ||
      statusJson.data.isOnline !== false ||
      statusJson.data.lastSeen !== null
    ) {
      throw new Error(`Unexpected status response: ${JSON.stringify(statusJson)}`);
    }

    const meRes = await fetch(`${serverUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${tokenAlice}` },
    });
    const meJson = await meRes.json();
    if (
      !meJson.success ||
      meJson.user.fullName !== "Alice Aurora" ||
      meJson.user.showReadReceipts !== false
    ) {
      throw new Error(`Unexpected /auth/me response: ${JSON.stringify(meJson)}`);
    }
    console.log("  ✅ PASS: Privacy settings and profile fields reflected across APIs");

    // TEST 3: Remove avatar via JSON PATCH /user/profile
    console.log("\n▶ TEST 3: Remove avatar via JSON PATCH /user/profile...");
    const removeRes = await fetch(`${serverUrl}/user/profile`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenAlice}`,
      },
      body: JSON.stringify({ avatarUrl: null, showLastSeen: true }),
    });
    const removeJson = await removeRes.json();
    if (!removeRes.ok || removeJson.user.avatarUrl !== null || removeJson.user.showLastSeen !== true) {
      throw new Error(`Avatar removal failed: ${JSON.stringify(removeJson)}`);
    }
    console.log("  ✅ PASS: Avatar removed & showLastSeen restored");

    console.log("\n==========================================================");
    console.log("   🎉 ALL USER PROFILE TESTS PASSED!");
    console.log("==========================================================");
  } catch (err) {
    console.error("\n❌ TEST FAILED:", err);
    process.exitCode = 1;
  } finally {
    if (socketBob) socketBob.disconnect();
    if (uploadedAvatarPath && fs.existsSync(uploadedAvatarPath)) {
      fs.unlinkSync(uploadedAvatarPath);
    }
    await UserModel.deleteMany({ _id: { $in: [alice._id, bob._id] } });
    await mongoose.connection.close();
  }
}

runProfileTests();
