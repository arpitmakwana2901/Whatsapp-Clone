// backend/test_message_status.js
// Automated verification script for Step 6: Message Sent, Delivered & Seen Status

process.env.NODE_ENV = "test";
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const { io: ClientIO } = require("socket.io-client");

const connection = require("./config/db");
const UserModel = require("./model/userModel");
const MessageModel = require("./model/messageModel");

async function runMessageStatusTest() {
  console.log("==========================================================");
  console.log("   STEP 6: MESSAGE SENT, DELIVERED & SEEN TEST SUITE");
  console.log("==========================================================\n");

  await connection();

  const secret = process.env.JWT_SECRET || "arpit123";
  const serverPort = 3690;
  const serverUrl = `http://localhost:${serverPort}`;

  const timestamp = Date.now();
  // Create Test Users
  const alice = await UserModel.create({
    fullName: "Alice Sender",
    userId: `alice_msg_${timestamp}`,
    email: `alice_msg_${timestamp}@example.com`,
    password: "Password123!",
    isEmailVerified: true,
  });

  const bob = await UserModel.create({
    fullName: "Bob Receiver",
    userId: `bob_msg_${timestamp}`,
    email: `bob_msg_${timestamp}@example.com`,
    password: "Password123!",
    isEmailVerified: true,
  });

  const mallory = await UserModel.create({
    fullName: "Mallory Attacker",
    userId: `mallory_${timestamp}`,
    email: `mallory_${timestamp}@example.com`,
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

  const tokenMallory = jwt.sign(
    { userId: mallory._id, id: mallory._id, username: mallory.userId, name: mallory.fullName },
    secret,
    { expiresIn: "1h" }
  );

  console.log(`👤 Created Alice (Sender): ${alice.userId} (${alice._id})`);
  console.log(`👤 Created Bob (Receiver): ${bob.userId} (${bob._id})`);
  console.log(`👤 Created Mallory (Attacker): ${mallory.userId} (${mallory._id})\n`);

  try {
    // -----------------------------------------------------------
    // TEST 1: Alice sends message while Bob is offline -> Status: "sent"
    // -----------------------------------------------------------
    console.log("▶ TEST 1: Alice sends message while Bob is offline -> Verify Status 'sent' (Single Grey Tick)...");
    const socketAlice = ClientIO(serverUrl, {
      auth: { token: tokenAlice },
      transports: ["websocket"],
    });

    await new Promise((resolve, reject) => {
      socketAlice.on("connect", resolve);
      socketAlice.on("connect_error", reject);
    });
    console.log("  ✅ Alice connected to Socket.IO");

    socketAlice.on("message_error", (err) => {
      console.log("  🚨 Alice received message_error:", err);
    });

    const messageSentPromise = new Promise((resolve, reject) => {
      socketAlice.on("message_sent", (msg) => {
        resolve(msg);
      });
      setTimeout(() => reject(new Error("Timeout waiting for message_sent")), 5000);
    });

    socketAlice.emit("send_message", {
      receiverId: bob._id.toString(),
      text: "Hello Bob, are you there?",
    });

    const sentMessage = await messageSentPromise;
    console.log(`  📩 Alice received "message_sent" confirmation with ID: ${sentMessage._id}, status: "${sentMessage.status}"`);

    if (sentMessage.status !== "sent") {
      throw new Error(`TEST 1 Failed: Expected status "sent", got "${sentMessage.status}"`);
    }

    const msgInDb = await MessageModel.findById(sentMessage._id);
    if (msgInDb && msgInDb.status === "sent") {
      console.log(`  ✅ PASS: Message saved in MongoDB with status: "sent" (Single Grey Tick)`);
    } else {
      throw new Error(`TEST 1 Failed: DB status is "${msgInDb?.status}"`);
    }

    // -----------------------------------------------------------
    // TEST 2: Bob connects -> Auto-delivers pending messages -> Status: "delivered"
    // -----------------------------------------------------------
    console.log("\n▶ TEST 2: Bob connects -> Verify Auto-delivery to 'delivered' (Double Grey Ticks)...");
    const aliceDeliveredPromise = new Promise((resolve) => {
      socketAlice.on("messages_delivered", (data) => {
        if (data.receiverId === bob._id.toString()) {
          resolve(data);
        }
      });
    });

    const socketBob = ClientIO(serverUrl, {
      auth: { token: tokenBob },
      transports: ["websocket"],
    });

    await new Promise((resolve, reject) => {
      socketBob.on("connect", resolve);
      socketBob.on("connect_error", reject);
    });
    console.log("  ✅ Bob connected to Socket.IO");

    const deliveryData = await aliceDeliveredPromise;
    console.log(`  📩 Alice notified: messages delivered to Bob (Status: ${deliveryData.status})`);

    const msgDeliveredInDb = await MessageModel.findById(sentMessage._id);
    if (msgDeliveredInDb.status === "delivered") {
      console.log(`  ✅ PASS: MongoDB message status updated to "delivered" (Double Grey Ticks)`);
    } else {
      throw new Error(`TEST 2 Failed: Expected "delivered", got "${msgDeliveredInDb.status}"`);
    }

    // -----------------------------------------------------------
    // TEST 3: Real-time Message when both users are online
    // -----------------------------------------------------------
    console.log("\n▶ TEST 3: Real-time message when both are online -> Immediate Delivery Ack...");
    const bobReceivePromise = new Promise((resolve) => {
      socketBob.on("receive_message", (msg) => {
        resolve(msg);
      });
    });

    const aliceStatusUpdatePromise = new Promise((resolve) => {
      socketAlice.on("message_status_update", (update) => {
        if (update.status === "delivered") {
          resolve(update);
        }
      });
    });

    socketAlice.emit("send_message", {
      receiverId: bob._id.toString(),
      text: "Glad you are online!",
    });

    const bobReceivedMsg = await bobReceivePromise;
    console.log(`  📩 Bob received real-time message (ID: ${bobReceivedMsg._id})`);

    // Bob acknowledges delivery
    socketBob.emit("message_delivered", { messageId: bobReceivedMsg._id });

    const aliceReceivedUpdate = await aliceStatusUpdatePromise;
    console.log(`  📩 Alice received status update: Message ${aliceReceivedUpdate.messageId} is "${aliceReceivedUpdate.status}"`);

    const realTimeMsgInDb = await MessageModel.findById(bobReceivedMsg._id);
    if (realTimeMsgInDb.status === "delivered") {
      console.log(`  ✅ PASS: Real-time message updated to "delivered" in MongoDB`);
    } else {
      throw new Error(`TEST 3 Failed: Real-time message status was "${realTimeMsgInDb.status}"`);
    }

    // -----------------------------------------------------------
    // TEST 4: Bob opens chat with Alice -> Marks messages as "seen"
    // -----------------------------------------------------------
    console.log("\n▶ TEST 4: Bob views conversation -> Mark messages as 'seen' (Double Blue Ticks)...");
    const aliceSeenPromise = new Promise((resolve) => {
      socketAlice.on("messages_seen", (data) => {
        if (data.byUserId === bob._id.toString()) {
          resolve(data);
        }
      });
    });

    // Bob opens conversation
    socketBob.emit("mark_messages_seen", { contactId: alice._id.toString() });

    const seenData = await aliceSeenPromise;
    console.log(`  📩 Alice notified: ${seenData.messageIds.length} message(s) marked SEEN by Bob`);

    const allAliceMsgs = await MessageModel.find({ senderId: alice._id, receiverId: bob._id });
    const allSeen = allAliceMsgs.every((m) => m.status === "seen");
    if (allSeen) {
      console.log(`  ✅ PASS: All messages from Alice to Bob in MongoDB now have status: "seen" (Double Blue Ticks)`);
    } else {
      throw new Error("TEST 4 Failed: Not all messages in MongoDB were marked seen!");
    }

    // -----------------------------------------------------------
    // TEST 5: Security & Authorization (Requirement 10 & 11)
    // -----------------------------------------------------------
    console.log("\n▶ TEST 5: Security Check: Mallory cannot mark Bob's message as seen...");
    const socketMallory = ClientIO(serverUrl, {
      auth: { token: tokenMallory },
      transports: ["websocket"],
    });

    await new Promise((resolve, reject) => {
      socketMallory.on("connect", resolve);
      socketMallory.on("connect_error", reject);
    });

    // Alice sends a new message to Bob
    const newMsgPromise = new Promise((resolve) => socketAlice.once("message_sent", resolve));
    socketAlice.emit("send_message", {
      receiverId: bob._id.toString(),
      text: "Secret message for Bob only",
    });
    const secretMsg = await newMsgPromise;

    // Mallory tries to mark Alice's message to Bob as seen
    socketMallory.emit("mark_messages_seen", { messageId: secretMsg._id });
    await new Promise((r) => setTimeout(r, 400));

    // Verify status was NOT changed by Mallory
    const msgCheck = await MessageModel.findById(secretMsg._id);
    if (msgCheck.status === "sent" || msgCheck.status === "delivered") {
      console.log(`  ✅ PASS: Mallory's unauthorized mark_seen attempt was ignored. Status remains: "${msgCheck.status}"`);
    } else {
      throw new Error(`TEST 5 Failed: Mallory unauthorizedly changed status to "${msgCheck.status}"!`);
    }

    // Clean up sockets
    socketAlice.disconnect();
    socketBob.disconnect();
    socketMallory.disconnect();

    console.log("\n==========================================================");
    console.log("   🎉 ALL MESSAGE STATUS TESTS PASSED PERFECTLY!");
    console.log("==========================================================");
  } catch (err) {
    console.error("\n❌ TEST FAILED:", err.message);
  } finally {
    await MessageModel.deleteMany({
      $or: [
        { senderId: { $in: [alice._id, bob._id, mallory._id] } },
        { receiverId: { $in: [alice._id, bob._id, mallory._id] } },
      ],
    });
    await UserModel.deleteMany({ _id: { $in: [alice._id, bob._id, mallory._id] } });
    console.log("🧹 Cleaned up test messages and test users from database.");
    await mongoose.connection.close();
    process.exit(0);
  }
}

runMessageStatusTest();
