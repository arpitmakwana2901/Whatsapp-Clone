// backend/test_online_status.js
// Automated verification script for Online / Offline Status and Last Seen (Step 5)

process.env.NODE_ENV = "test";
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const { io: ClientIO } = require("socket.io-client");

const connection = require("./config/db");
const UserModel = require("./model/userModel");

async function runOnlineStatusTest() {
  console.log("==========================================================");
  console.log("   STEP 5: ONLINE / OFFLINE & LAST SEEN TEST SUITE");
  console.log("==========================================================\n");

  await connection();

  const secret = process.env.JWT_SECRET || "arpit123";
  const serverPort = 3690;
  const serverUrl = `http://localhost:${serverPort}`;

  // Create two distinct test users in MongoDB
  const timestamp = Date.now();
  const user1 = await UserModel.create({
    fullName: "Alice Status Test",
    userId: `alice_${timestamp}`,
    email: `alice_${timestamp}@example.com`,
    password: "Password123!",
    isEmailVerified: true,
    isOnline: false,
    lastSeen: new Date(Date.now() - 3600000), // 1 hour ago
  });

  const user2 = await UserModel.create({
    fullName: "Bob Status Test",
    userId: `bob_${timestamp}`,
    email: `bob_${timestamp}@example.com`,
    password: "Password123!",
    isEmailVerified: true,
    isOnline: false,
    lastSeen: new Date(Date.now() - 7200000), // 2 hours ago
  });

  const token1 = jwt.sign(
    { userId: user1._id, id: user1._id, username: user1.userId, name: user1.fullName },
    secret,
    { expiresIn: "1h" }
  );

  const token2 = jwt.sign(
    { userId: user2._id, id: user2._id, username: user2.userId, name: user2.fullName },
    secret,
    { expiresIn: "1h" }
  );

  console.log(`👤 Created Test User 1 (Alice): ${user1.userId} (ID: ${user1._id})`);
  console.log(`👤 Created Test User 2 (Bob): ${user2.userId} (ID: ${user2._id})\n`);

  try {
    // -----------------------------------------------------------
    // TEST 1: Connect User 2 (Bob) as observer
    // -----------------------------------------------------------
    console.log("▶ TEST 1: Connecting Bob (User 2) as observer...");
    const socketBob = ClientIO(serverUrl, {
      auth: { token: token2 },
      transports: ["websocket"],
    });

    await new Promise((resolve, reject) => {
      socketBob.on("connect", () => {
        console.log("  ✅ PASS: Bob connected successfully to Socket.IO");
        resolve();
      });
      socketBob.on("connect_error", reject);
    });

    // -----------------------------------------------------------
    // TEST 2: Connect User 1 (Alice) & Verify Online Status Change
    // -----------------------------------------------------------
    console.log("\n▶ TEST 2: Connect Alice & Verify Online Status Broadcast to Bob...");
    const statusBroadcastPromise = new Promise((resolve) => {
      socketBob.on("user_status_change", (data) => {
        if (data.userId === user1._id.toString()) {
          console.log(`  📩 Bob received real-time broadcast: Alice is ${data.isOnline ? "ONLINE 🟢" : "OFFLINE 🔴"}`);
          resolve(data);
        }
      });
    });

    const socketAlice1 = ClientIO(serverUrl, {
      auth: { token: token1 },
      transports: ["websocket"],
    });

    await new Promise((resolve, reject) => {
      socketAlice1.on("connect", () => {
        console.log("  ✅ PASS: Alice connected Socket 1 to Socket.IO");
        resolve();
      });
      socketAlice1.on("connect_error", reject);
    });

    const broadcastData = await statusBroadcastPromise;
    if (broadcastData.isOnline === true) {
      console.log("  ✅ PASS: Online status broadcast received with isOnline: true");
    } else {
      throw new Error(`TEST 2 Failed: Expected isOnline: true, got ${broadcastData.isOnline}`);
    }

    // Verify in MongoDB
    const aliceInDb = await UserModel.findById(user1._id);
    if (aliceInDb.isOnline === true) {
      console.log("  ✅ PASS: Alice marked isOnline: true in MongoDB");
    } else {
      throw new Error("TEST 2 Failed: Alice not marked isOnline: true in MongoDB");
    }

    // -----------------------------------------------------------
    // TEST 3: Bob queries Alice's status via get_user_status event
    // -----------------------------------------------------------
    console.log("\n▶ TEST 3: Query Alice's status via get_user_status socket event...");
    const queryStatusPromise = new Promise((resolve) => {
      socketBob.on("user_status", (status) => {
        if (status.userId === user1._id.toString()) {
          resolve(status);
        }
      });
    });
    socketBob.emit("get_user_status", { userId: user1._id.toString() });
    const queriedStatus = await queryStatusPromise;
    if (queriedStatus.isOnline === true) {
      console.log("  ✅ PASS: Queried status confirmed Alice is ONLINE via Socket.IO");
    } else {
      throw new Error(`TEST 3 Failed: get_user_status returned isOnline: ${queriedStatus.isOnline}`);
    }

    // -----------------------------------------------------------
    // TEST 4: Multiple connections (Requirement 8)
    // -----------------------------------------------------------
    console.log("\n▶ TEST 4: Multi-connection handling (Alice opens Socket 2)...");
    const socketAlice2 = ClientIO(serverUrl, {
      auth: { token: token1 },
      transports: ["websocket"],
    });

    await new Promise((resolve, reject) => {
      socketAlice2.on("connect", () => {
        console.log("  ✅ PASS: Alice connected second socket (Socket 2)");
        resolve();
      });
      socketAlice2.on("connect_error", reject);
    });

    console.log("  Closing Alice's Socket 1 (Socket 2 remains active)...");
    let prematureOfflineBroadcast = false;
    const tempListener = (data) => {
      if (data.userId === user1._id.toString() && data.isOnline === false) {
        prematureOfflineBroadcast = true;
      }
    };
    socketBob.on("user_status_change", tempListener);

    socketAlice1.disconnect();
    // Wait 500ms to allow server processing
    await new Promise((r) => setTimeout(r, 500));
    socketBob.off("user_status_change", tempListener);

    if (prematureOfflineBroadcast) {
      throw new Error("TEST 4 Failed: Alice was prematurely marked offline while Socket 2 was still active!");
    }

    const aliceStillOnline = await UserModel.findById(user1._id);
    if (aliceStillOnline.isOnline === true) {
      console.log("  ✅ PASS: Alice remains ONLINE in MongoDB while second active connection exists");
    } else {
      throw new Error("TEST 4 Failed: Alice marked offline in MongoDB despite active Socket 2!");
    }

    // -----------------------------------------------------------
    // TEST 5: Complete disconnect (Socket 2 closes) -> Offline + lastSeen
    // -----------------------------------------------------------
    console.log("\n▶ TEST 5: Disconnect Alice's final socket -> Verify Offline & lastSeen in MongoDB...");
    const offlineBroadcastPromise = new Promise((resolve) => {
      socketBob.on("user_status_change", (data) => {
        if (data.userId === user1._id.toString() && data.isOnline === false) {
          console.log(`  📩 Bob received real-time broadcast: Alice is now OFFLINE 🔴 (lastSeen: ${data.lastSeen})`);
          resolve(data);
        }
      });
    });

    socketAlice2.disconnect();
    const offlineData = await offlineBroadcastPromise;

    if (offlineData.isOnline === false && offlineData.lastSeen) {
      console.log("  ✅ PASS: Offline broadcast delivered with lastSeen timestamp");
    } else {
      throw new Error(`TEST 5 Failed: Invalid offline data: ${JSON.stringify(offlineData)}`);
    }

    // Verify in MongoDB
    const aliceOfflineInDb = await UserModel.findById(user1._id);
    if (aliceOfflineInDb.isOnline === false && aliceOfflineInDb.lastSeen) {
      console.log(`  ✅ PASS: MongoDB successfully recorded Alice as isOnline: false and lastSeen: ${aliceOfflineInDb.lastSeen.toISOString()}`);
    } else {
      throw new Error("TEST 5 Failed: MongoDB does not show offline or lastSeen");
    }

    // Clean up sockets
    socketBob.disconnect();

    console.log("\n==========================================================");
    console.log("   🎉 ALL ONLINE / OFFLINE & LAST SEEN TESTS PASSED!");
    console.log("==========================================================");
  } catch (err) {
    console.error("\n❌ TEST FAILED:", err.message);
  } finally {
    // Clean up test users
    await UserModel.deleteMany({ _id: { $in: [user1._id, user2._id] } });
    console.log("🧹 Cleaned up temporary test users from database.");
    await mongoose.connection.close();
    process.exit(0);
  }
}

runOnlineStatusTest();
