// backend/test_call_system.js
// Automated verification script for Call Signaling, LiveKit Token Generation & Call History API

process.env.NODE_ENV = "test";
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const mongoose = require("mongoose");
const assert = require("assert");

const connection = require("./config/db");
const UserModel = require("./model/userModel");
const CallModel = require("./model/callModel");
const {
  initiateCall,
  acceptCall,
  rejectCall,
  endCall,
  getCallTokenForParticipant,
} = require("./services/callService");
const { getCallHistory, issueCallToken } = require("./controllers/callController");

function createMockIo() {
  const events = [];
  const rooms = new Map();

  return {
    events,
    sockets: {
      adapter: {
        rooms,
      },
    },
    setOnlineRoom(userId, count = 1) {
      if (count > 0) {
        rooms.set(String(userId), { size: count });
      } else {
        rooms.delete(String(userId));
      }
    },
    to(roomId) {
      return {
        emit(event, payload) {
          events.push({ roomId: String(roomId), event, payload });
        },
      };
    },
    getEventsFor(roomId, eventName) {
      return events.filter(
        (e) => e.roomId === String(roomId) && (!eventName || e.event === eventName)
      );
    },
    clearEvents() {
      events.length = 0;
    },
  };
}

function createMockReqRes(userId, body = {}, query = {}) {
  const req = {
    user: { userId: String(userId), id: String(userId) },
    body,
    query,
    app: { get: () => null },
  };
  let statusCode = 200;
  let data = null;
  const res = {
    status(code) {
      statusCode = code;
      return res;
    },
    json(payload) {
      data = payload;
      return res;
    },
    getStatusCode: () => statusCode,
    getData: () => data,
  };
  return { req, res };
}

async function runTests() {
  console.log("==========================================================");
  console.log("   TAVRA CALL SIGNALING & HISTORY TEST SUITE");
  console.log("==========================================================\n");

  await connection();

  const ts = Date.now();
  const createdUserIds = [];
  const createdCallIds = [];

  try {
    const [caller, receiver, outsider] = await UserModel.create([
      {
        fullName: "Call Tester One",
        userId: `call_caller_${ts}`,
        email: `call_caller_${ts}@example.com`,
        mobileNumber: `+9198${ts.toString().slice(-8)}`,
        password: "hashed_password",
        isEmailVerified: true,
      },
      {
        fullName: "Call Tester Two",
        userId: `call_receiver_${ts}`,
        email: `call_receiver_${ts}@example.com`,
        mobileNumber: `+9197${ts.toString().slice(-8)}`,
        password: "hashed_password",
        isEmailVerified: true,
      },
      {
        fullName: "Call Outsider",
        userId: `call_outsider_${ts}`,
        email: `call_outsider_${ts}@example.com`,
        mobileNumber: `+9196${ts.toString().slice(-8)}`,
        password: "hashed_password",
        isEmailVerified: true,
      },
    ]);

    createdUserIds.push(caller._id, receiver._id, outsider._id);
    const callerId = caller._id.toString();
    const receiverId = receiver._id.toString();
    const outsiderId = outsider._id.toString();

    const mockIo = createMockIo();
    mockIo.setOnlineRoom(callerId, 1);
    mockIo.setOnlineRoom(receiverId, 1);

    // 1. LiveKit token test with temporary env vars
    process.env.LIVEKIT_URL = "wss://test.livekit.cloud";
    process.env.LIVEKIT_API_KEY = "APIKeyTest123456";
    process.env.LIVEKIT_API_SECRET = "APISecretTest123456789012345678901234";

    console.log("▶ TEST 1: Initiate Video Call & Emit Socket Events + LiveKit Token...");
    const initRes = await initiateCall({
      callerId,
      receiverId,
      callType: "video",
      io: mockIo,
    });
    assert.strictEqual(initRes.success, true);
    assert.strictEqual(initRes.call.status, "ringing");
    assert.strictEqual(initRes.livekit.configured, true);
    assert.ok(typeof initRes.livekit.token === "string" && initRes.livekit.token.length > 20);
    createdCallIds.push(initRes.call.id);

    const outgoingEvents = mockIo.getEventsFor(callerId, "call:outgoing");
    const incomingEvents = mockIo.getEventsFor(receiverId, "call:incoming");
    assert.strictEqual(outgoingEvents.length, 1);
    assert.strictEqual(incomingEvents.length, 1);
    assert.strictEqual(incomingEvents[0].payload.caller.id, callerId);
    console.log("  ✅ PASS: call:outgoing & call:incoming emitted with LiveKit token");

    // 2. Busy check when receiver is already ringing
    console.log("\n▶ TEST 2: Busy Status When Receiver Is Already In A Call...");
    const busyRes = await initiateCall({
      callerId: outsiderId,
      receiverId,
      callType: "voice",
      io: mockIo,
    });
    assert.strictEqual(busyRes.success, false);
    assert.strictEqual(busyRes.statusCode, 409);
    assert.strictEqual(busyRes.reason, "busy");
    if (busyRes.callId) createdCallIds.push(busyRes.callId);
    assert.strictEqual(mockIo.getEventsFor(outsiderId, "call:busy").length, 1);
    console.log("  ✅ PASS: Receiver busy properly detected & call:busy emitted");

    // 3. Accept Call & Issue Receiver LiveKit Token
    console.log("\n▶ TEST 3: Accept Call & Issue Participant Token...");
    mockIo.clearEvents();
    const acceptRes = await acceptCall({
      callId: initRes.call.id,
      userId: receiverId,
      io: mockIo,
    });
    assert.strictEqual(acceptRes.success, true);
    assert.strictEqual(acceptRes.status, "ongoing");
    assert.strictEqual(acceptRes.livekit.configured, true);
    assert.ok(acceptRes.livekit.token);
    assert.strictEqual(mockIo.getEventsFor(callerId, "call:accepted").length, 1);
    assert.strictEqual(mockIo.getEventsFor(receiverId, "call:accepted").length, 1);

    // Outsider cannot request call token
    const forbiddenToken = await getCallTokenForParticipant({
      callId: initRes.call.id,
      userId: outsiderId,
    });
    assert.strictEqual(forbiddenToken.success, false);
    assert.strictEqual(forbiddenToken.statusCode, 403);

    // Caller can refresh token via REST controller
    const { req: tokReq, res: tokRes } = createMockReqRes(callerId, {
      callId: initRes.call.id,
    });
    await issueCallToken(tokReq, tokRes);
    assert.strictEqual(tokRes.getStatusCode(), 200);
    assert.strictEqual(tokRes.getData().success, true);
    assert.ok(tokRes.getData().livekit.token);
    console.log("  ✅ PASS: Call accepted, tokens issued, non-participant blocked (403)");

    // 4. End Call
    console.log("\n▶ TEST 4: End Ongoing Call & Duration Calculation...");
    await new Promise((r) => setTimeout(r, 1100));
    const endRes = await endCall({
      callId: initRes.call.id,
      userId: callerId,
      io: mockIo,
    });
    assert.strictEqual(endRes.success, true);
    assert.strictEqual(endRes.status, "ended");
    assert.ok(endRes.durationSec >= 1);
    assert.strictEqual(mockIo.getEventsFor(receiverId, "call:ended").length, 1);
    console.log(`  ✅ PASS: Call ended with durationSec=${endRes.durationSec}`);

    // 5. Reject Voice Call
    console.log("\n▶ TEST 5: Reject Incoming Voice Call...");
    const voiceInit = await initiateCall({
      callerId,
      receiverId,
      callType: "voice",
      io: mockIo,
    });
    assert.strictEqual(voiceInit.success, true);
    createdCallIds.push(voiceInit.call.id);

    const rejectRes = await rejectCall({
      callId: voiceInit.call.id,
      userId: receiverId,
      io: mockIo,
    });
    assert.strictEqual(rejectRes.success, true);
    assert.strictEqual(rejectRes.status, "rejected");
    console.log("  ✅ PASS: Incoming voice call rejected cleanly");

    // 6. Auto-Missed Call on Ring Timeout
    console.log("\n▶ TEST 6: Missed Call Timeout...");
    mockIo.clearEvents();
    const missedInit = await initiateCall({
      callerId,
      receiverId,
      callType: "voice",
      io: mockIo,
      ringTimeoutMs: 150,
    });
    assert.strictEqual(missedInit.success, true);
    createdCallIds.push(missedInit.call.id);
    await new Promise((r) => setTimeout(r, 300));
    assert.strictEqual(mockIo.getEventsFor(callerId, "call:missed").length, 1);
    assert.strictEqual(mockIo.getEventsFor(receiverId, "call:missed").length, 1);
    console.log("  ✅ PASS: Unanswered call automatically marked missed");

    // 7. Call History REST API
    console.log("\n▶ TEST 7: GET /calls History Endpoint...");
    const { req: histReq, res: histRes } = createMockReqRes(receiverId, {}, { limit: 10 });
    await getCallHistory(histReq, histRes);
    assert.strictEqual(histRes.getStatusCode(), 200);
    const history = histRes.getData().data;
    assert.ok(Array.isArray(history) && history.length >= 3);
    assert.strictEqual(history[0].direction, "incoming");
    assert.strictEqual(history[0].isMissed, true);
    assert.strictEqual(history[0].peer.id, callerId);
    console.log(`  ✅ PASS: Call history returned ${history.length} formatted records`);

    console.log("\n==========================================================");
    console.log("   🎉 ALL 7 CALL SIGNALING & HISTORY TESTS PASSED!");
    console.log("==========================================================");
  } catch (err) {
    console.error("\n❌ TEST SUITE FAILED:", err);
    process.exitCode = 1;
  } finally {
    if (createdCallIds.length > 0) {
      await CallModel.deleteMany({ _id: { $in: createdCallIds } }).catch(() => { });
    }
    if (createdUserIds.length > 0) {
      await UserModel.deleteMany({ _id: { $in: createdUserIds } }).catch(() => { });
    }
    await mongoose.connection.close();
    process.exit(process.exitCode || 0);
  }
}

runTests();
