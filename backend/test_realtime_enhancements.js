// backend/test_realtime_enhancements.js
// Automated verification script for Core Real-Time Chat Enhancements:
// 1. Typing Indicator (typing_start, typing_stop -> user_typing)
// 2. Conversations Summary API (unreadCounts, lastMessage, isOutgoing)
// 3. Unread count reset on seen

process.env.NODE_ENV = "test";
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const { io: ClientIO } = require("socket.io-client");

const connection = require("./config/db");
const UserModel = require("./model/userModel");
const MessageModel = require("./model/messageModel");

async function runEnhancementsTest() {
  console.log("==========================================================");
  console.log("   CORE REAL-TIME CHAT ENHANCEMENTS TEST SUITE");
  console.log("==========================================================\n");

  await connection();

  const secret = process.env.JWT_SECRET || "arpit123";
  const serverPort = 3690;
  const serverUrl = `http://localhost:${serverPort}`;

  const timestamp = Date.now();

  // Create Test Users
  const userA = await UserModel.create({
    fullName: "Alpha Tester",
    userId: `alpha_${timestamp}`,
    email: `alpha_${timestamp}@example.com`,
    password: "Password123!",
    isEmailVerified: true,
  });

  const userB = await UserModel.create({
    fullName: "Beta Tester",
    userId: `beta_${timestamp}`,
    email: `beta_${timestamp}@example.com`,
    password: "Password123!",
    isEmailVerified: true,
  });

  const tokenA = jwt.sign(
    { userId: userA._id, id: userA._id, username: userA.userId, name: userA.fullName },
    secret,
    { expiresIn: "1h" }
  );

  const tokenB = jwt.sign(
    { userId: userB._id, id: userB._id, username: userB.userId, name: userB.fullName },
    secret,
    { expiresIn: "1h" }
  );

  console.log(`[TEST SETUP] Created User A: ${userA.userId} (${userA._id})`);
  console.log(`[TEST SETUP] Created User B: ${userB.userId} (${userB._id})\n`);

  // Connect sockets
  const socketA = ClientIO(serverUrl, {
    transports: ["websocket"],
    auth: { token: tokenA },
    autoConnect: true,
  });

  const socketB = ClientIO(serverUrl, {
    transports: ["websocket"],
    auth: { token: tokenB },
    autoConnect: true,
  });

  await Promise.all([
    new Promise((resolve) => socketA.once("connect", resolve)),
    new Promise((resolve) => socketB.once("connect", resolve)),
  ]);

  console.log("[SOCKET CONNECT] ✅ Both User A and User B connected to Socket.IO\n");

  try {
    // -------------------------------------------------------------
    // TEST 1: Typing Indicator (Start & Stop)
    // -------------------------------------------------------------
    console.log("--- TEST 1: Typing Indicator (typing_start & typing_stop) ---");
    let typingReceivedPromise = new Promise((resolve) => {
      socketB.once("user_typing", (data) => {
        resolve(data);
      });
    });

    socketA.emit("typing_start", { receiverId: userB._id.toString() });
    let typingData = await typingReceivedPromise;

    if (typingData.senderId === userA._id.toString() && typingData.isTyping === true) {
      console.log("✅ User B received user_typing event: isTyping = true from User A");
    } else {
      throw new Error(`Unexpected typing data: ${JSON.stringify(typingData)}`);
    }

    typingReceivedPromise = new Promise((resolve) => {
      socketB.once("user_typing", (data) => {
        resolve(data);
      });
    });

    socketA.emit("typing_stop", { receiverId: userB._id.toString() });
    typingData = await typingReceivedPromise;

    if (typingData.senderId === userA._id.toString() && typingData.isTyping === false) {
      console.log("✅ User B received user_typing event: isTyping = false from User A\n");
    } else {
      throw new Error(`Unexpected typing stop data: ${JSON.stringify(typingData)}`);
    }

    // -------------------------------------------------------------
    // TEST 2: Send Messages and Verify Unread Count & Last Message
    // -------------------------------------------------------------
    console.log("--- TEST 2: Send Messages & Conversations Summary API ---");
    const msg1Promise = new Promise((resolve) => socketB.once("receive_message", resolve));
    socketA.emit("send_message", {
      text: "First message for unread test",
      receiverId: userB._id.toString(),
    });
    await msg1Promise;

    const msg2Promise = new Promise((resolve) => socketB.once("receive_message", resolve));
    socketA.emit("send_message", {
      text: "Second message for unread test",
      receiverId: userB._id.toString(),
    });
    await msg2Promise;

    console.log("✅ Sent 2 messages from User A to User B");

    // Fetch conversations summary via HTTP GET /messages/conversations as User B
    const summaryRes = await fetch(`${serverUrl}/messages/conversations`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${tokenB}`,
        "Content-Type": "application/json",
      },
    });

    const summaryJson = await summaryRes.json();
    console.log(`[API RESPONSE] GET /messages/conversations:`, summaryJson);

    if (!summaryJson.success || !Array.isArray(summaryJson.data)) {
      throw new Error("Failed to fetch conversations summary");
    }

    const convWithA = summaryJson.data.find(
      (c) => c.contactId === userA._id.toString()
    );

    if (!convWithA) {
      throw new Error("Conversation with User A not found in summary");
    }

    if (convWithA.unreadCount === 2) {
      console.log(`✅ User B sees exact unreadCount = 2 for User A`);
    } else {
      throw new Error(`Expected unreadCount = 2, got: ${convWithA.unreadCount}`);
    }

    if (convWithA.lastMessage === "Second message for unread test") {
      console.log(`✅ User B sees exact lastMessage = "${convWithA.lastMessage}"\n`);
    } else {
      throw new Error(`Expected lastMessage match, got: ${convWithA.lastMessage}`);
    }

    // -------------------------------------------------------------
    // TEST 3: Seen Status Resets Unread Count
    // -------------------------------------------------------------
    console.log("--- TEST 3: Seen Status Resets Unread Count ---");
    // User B opens chat with User A (marks seen via socket or GET /messages/:contactId)
    socketB.emit("mark_messages_seen", { contactId: userA._id.toString() });

    // Wait a brief moment for MongoDB update
    await new Promise((r) => setTimeout(r, 400));

    // Re-check conversations summary for User B
    const summaryRes2 = await fetch(`${serverUrl}/messages/conversations`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${tokenB}`,
        "Content-Type": "application/json",
      },
    });

    const summaryJson2 = await summaryRes2.json();
    const convWithAAfterSeen = summaryJson2.data.find(
      (c) => c.contactId === userA._id.toString()
    );

    if (convWithAAfterSeen && convWithAAfterSeen.unreadCount === 0) {
      console.log(`✅ Unread count for User A correctly reset to 0 after messages marked seen\n`);
    } else {
      throw new Error(
        `Expected unreadCount = 0 after seen, got: ${convWithAAfterSeen?.unreadCount}`
      );
    }

    console.log("==========================================================");
    console.log("   🎉 ALL REAL-TIME ENHANCEMENT TESTS PASSED! 🎉");
    console.log("==========================================================");
  } finally {
    socketA.disconnect();
    socketB.disconnect();

    // Cleanup test records
    await MessageModel.deleteMany({
      $or: [
        { senderId: userA._id },
        { receiverId: userA._id },
        { senderId: userB._id },
        { receiverId: userB._id },
      ],
    });
    await UserModel.deleteMany({ _id: { $in: [userA._id, userB._id] } });
    await mongoose.connection.close();
  }
}

runEnhancementsTest()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error("❌ Test failed:", err);
    process.exit(1);
  });
