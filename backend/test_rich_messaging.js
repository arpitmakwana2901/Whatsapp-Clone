// backend/test_rich_messaging.js
// Automated verification script for Rich Messaging: Media Upload, Audio, Reply, Forward, Reactions, Delete

process.env.NODE_ENV = "test";
const path = require("path");
const fs = require("fs");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const { io: ClientIO } = require("socket.io-client");

const connection = require("./config/db");
const UserModel = require("./model/userModel");
const MessageModel = require("./model/messageModel");

async function runRichMessagingTests() {
  console.log("==========================================================");
  console.log("   RICH MESSAGING & MEDIA TEST SUITE");
  console.log("==========================================================\n");

  await connection();

  const secret = process.env.JWT_SECRET || "arpit123";
  const serverUrl = "http://localhost:3690";
  const ts = Date.now();

  const alice = await UserModel.create({
    fullName: "Alice Rich",
    userId: `alice_rich_${ts}`,
    email: `alice_rich_${ts}@example.com`,
    password: "Password123!",
    isEmailVerified: true,
  });

  const bob = await UserModel.create({
    fullName: "Bob Rich",
    userId: `bob_rich_${ts}`,
    email: `bob_rich_${ts}@example.com`,
    password: "Password123!",
    isEmailVerified: true,
  });

  const mallory = await UserModel.create({
    fullName: "Mallory Rich",
    userId: `mallory_rich_${ts}`,
    email: `mallory_rich_${ts}@example.com`,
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

  let uploadedFilePath = null;
  let socketAlice;
  let socketBob;
  let socketMallory;

  try {
    // 1. Test Media Upload API (POST /messages/upload) & static serving (/uploads/...)
    console.log("▶ TEST 1: Media upload endpoint & static file serving...");
    const form = new FormData();
    const sampleContent = new Blob(["fake-image-bytes"], { type: "image/jpeg" });
    form.append("file", sampleContent, "sample-photo.jpg");

    const uploadRes = await fetch(`${serverUrl}/messages/upload`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenAlice}` },
      body: form,
    });
    const uploadJson = await uploadRes.json();
    if (!uploadRes.ok || !uploadJson.success || !uploadJson.data?.mediaUrl) {
      throw new Error(`Upload failed: ${JSON.stringify(uploadJson)}`);
    }
    const mediaUrl = uploadJson.data.mediaUrl;
    uploadedFilePath = path.join(__dirname, mediaUrl.replace(/^\//, ""));

    const staticRes = await fetch(`${serverUrl}${mediaUrl}`);
    const staticText = await staticRes.text();
    if (!staticRes.ok || staticText !== "fake-image-bytes") {
      throw new Error(`Static serving failed: status ${staticRes.status}`);
    }
    console.log(`  ✅ PASS: Uploaded and served ${mediaUrl}`);

    // Connect sockets
    socketAlice = ClientIO(serverUrl, { auth: { token: tokenAlice }, transports: ["websocket"] });
    socketBob = ClientIO(serverUrl, { auth: { token: tokenBob }, transports: ["websocket"] });
    socketMallory = ClientIO(serverUrl, { auth: { token: tokenMallory }, transports: ["websocket"] });

    await Promise.all([
      new Promise((res, rej) => {
        socketAlice.on("connect", res);
        socketAlice.on("connect_error", rej);
      }),
      new Promise((res, rej) => {
        socketBob.on("connect", res);
        socketBob.on("connect_error", rej);
      }),
      new Promise((res, rej) => {
        socketMallory.on("connect", res);
        socketMallory.on("connect_error", rej);
      }),
    ]);

    // 2. Test Image message with caption, Voice Note with waveform, and Reply-to
    console.log("\n▶ TEST 2: Image message, Voice Note (waveform), and Reply-to...");
    const bobImgPromise = new Promise((res) => socketBob.once("receive_message", res));
    const aliceImgSent = new Promise((res) => socketAlice.once("message_sent", res));

    socketAlice.emit("send_message", {
      clientTempId: "temp-img-1",
      receiverId: bob._id.toString(),
      messageType: "image",
      mediaUrl,
      fileName: "sample-photo.jpg",
      fileSize: 16,
      mimeType: "image/jpeg",
      text: "Check out this photo!",
    });

    const [sentImg, recvImg] = await Promise.all([aliceImgSent, bobImgPromise]);
    if (sentImg.clientTempId !== "temp-img-1" || recvImg.messageType !== "image" || recvImg.mediaUrl !== mediaUrl) {
      throw new Error("Image message delivery mismatch");
    }
    console.log("  ✅ PASS: Image message with caption & clientTempId delivered");

    // Bob replies to Alice's image with a voice note
    const aliceVoicePromise = new Promise((res) => socketAlice.once("receive_message", res));
    socketBob.emit("send_message", {
      clientTempId: "temp-audio-1",
      receiverId: alice._id.toString(),
      messageType: "audio",
      mediaUrl: "/uploads/voice-sample.m4a",
      audioDuration: 4.5,
      waveform: [0.2, 0.7, 0.9, 0.4, 0.6],
      replyTo: {
        messageId: recvImg._id,
        senderId: alice._id.toString(),
        senderName: alice.fullName,
        text: recvImg.text,
        messageType: "image",
      },
      isForwarded: false,
    });

    const recvVoice = await aliceVoicePromise;
    if (
      recvVoice.messageType !== "audio" ||
      recvVoice.audioDuration !== 4.5 ||
      recvVoice.waveform?.length !== 5 ||
      recvVoice.replyTo?.messageId !== recvImg._id
    ) {
      throw new Error("Voice note / replyTo fields mismatch");
    }
    console.log("  ✅ PASS: Voice note with waveform and quoted replyTo delivered");

    // 3. Test Emoji Reactions (add, change, toggle off, unauthorized block)
    console.log("\n▶ TEST 3: Emoji reactions (add, replace, toggle off, authorization)...");
    const reactAddPromise = new Promise((res) => socketAlice.once("message_reaction_updated", res));
    socketBob.emit("react_message", { messageId: sentImg._id, emoji: "❤️" });
    const reactAdd = await reactAddPromise;
    if (reactAdd.reactions.length !== 1 || reactAdd.reactions[0].emoji !== "❤️") {
      throw new Error("Reaction add failed");
    }

    const reactChangePromise = new Promise((res) => socketAlice.once("message_reaction_updated", res));
    socketBob.emit("react_message", { messageId: sentImg._id, emoji: "😂" });
    const reactChange = await reactChangePromise;
    if (reactChange.reactions.length !== 1 || reactChange.reactions[0].emoji !== "😂") {
      throw new Error("Reaction replace failed");
    }

    const reactTogglePromise = new Promise((res) => socketAlice.once("message_reaction_updated", res));
    socketBob.emit("react_message", { messageId: sentImg._id, emoji: "😂" });
    const reactToggle = await reactTogglePromise;
    if (reactToggle.reactions.length !== 0) {
      throw new Error("Reaction toggle off failed");
    }

    // Mallory tries to react
    const malloryErrPromise = new Promise((res) => socketMallory.once("message_error", res));
    socketMallory.emit("react_message", { messageId: sentImg._id, emoji: "👍" });
    const malloryErr = await malloryErrPromise;
    if (!malloryErr.message.includes("authorized")) {
      throw new Error("Mallory was not blocked from reacting");
    }
    console.log("  ✅ PASS: Reactions add/replace/toggle-off and auth check passed");

    // 4. Test Delete for Me & Delete for Everyone
    console.log("\n▶ TEST 4: Delete for Me & Delete for Everyone...");
    // Bob tries to delete Alice's image for everyone -> must be rejected
    const bobUnauthorizedDel = new Promise((res) => socketBob.once("message_error", res));
    socketBob.emit("delete_message", { messageId: sentImg._id, deleteType: "for_everyone" });
    const bobDelErr = await bobUnauthorizedDel;
    if (!bobDelErr.message.includes("Only the sender")) {
      throw new Error("Receiver was not blocked from delete for everyone");
    }

    // Alice deletes her image for everyone
    const bobDelEveryonePromise = new Promise((res) => socketBob.once("message_deleted", res));
    socketAlice.emit("delete_message", { messageId: sentImg._id, deleteType: "for_everyone" });
    const bobDelEvent = await bobDelEveryonePromise;
    if (bobDelEvent.deleteType !== "for_everyone" || bobDelEvent.messageId !== sentImg._id) {
      throw new Error("Delete for everyone broadcast failed");
    }

    // Alice deletes Bob's voice note for herself only
    const aliceDelMePromise = new Promise((res) => socketAlice.once("message_deleted", res));
    socketAlice.emit("delete_message", { messageId: recvVoice._id, deleteType: "for_me" });
    const aliceDelMe = await aliceDelMePromise;
    if (aliceDelMe.deleteType !== "for_me" || aliceDelMe.messageId !== recvVoice._id) {
      throw new Error("Delete for me failed");
    }

    // Verify GET /messages/:contactId for Alice vs Bob
    const aliceHistoryRes = await fetch(`${serverUrl}/messages/${bob._id}`, {
      headers: { Authorization: `Bearer ${tokenAlice}` },
    });
    const aliceHistory = await aliceHistoryRes.json();
    // Alice should see only the deleted-for-everyone placeholder (voice note was deleted for_me)
    if (aliceHistory.data.length !== 1 || !aliceHistory.data[0].isDeletedForEveryone) {
      throw new Error(`Unexpected Alice history: ${JSON.stringify(aliceHistory.data)}`);
    }

    const bobHistoryRes = await fetch(`${serverUrl}/messages/${alice._id}`, {
      headers: { Authorization: `Bearer ${tokenBob}` },
    });
    const bobHistory = await bobHistoryRes.json();
    // Bob should still see both: deleted-for-everyone placeholder + his voice note
    if (bobHistory.data.length !== 2) {
      throw new Error(`Unexpected Bob history length: ${bobHistory.data.length}`);
    }
    console.log("  ✅ PASS: Delete for Everyone, Delete for Me, and history filtering passed");

    console.log("\n==========================================================");
    console.log("   🎉 ALL RICH MESSAGING TESTS PASSED!");
    console.log("==========================================================");
  } catch (err) {
    console.error("\n❌ TEST FAILED:", err);
    process.exitCode = 1;
  } finally {
    if (socketAlice) socketAlice.disconnect();
    if (socketBob) socketBob.disconnect();
    if (socketMallory) socketMallory.disconnect();

    if (uploadedFilePath && fs.existsSync(uploadedFilePath)) {
      fs.unlinkSync(uploadedFilePath);
    }

    await MessageModel.deleteMany({
      $or: [
        { senderId: { $in: [alice._id, bob._id, mallory._id] } },
        { receiverId: { $in: [alice._id, bob._id, mallory._id] } },
      ],
    });
    await UserModel.deleteMany({ _id: { $in: [alice._id, bob._id, mallory._id] } });
    await mongoose.connection.close();
  }
}

runRichMessagingTests();
