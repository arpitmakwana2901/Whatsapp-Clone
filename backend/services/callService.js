const crypto = require("crypto");
const mongoose = require("mongoose");
const CallModel = require("../model/callModel");
const UserModel = require("../model/userModel");
const { createCallParticipantToken } = require("./livekitService");
const { sendCallPushNotification } = require("./pushService");

const DEFAULT_RING_TIMEOUT_MS = 45 * 1000;
const ALLOWED_CALL_TYPES = new Set(["voice", "video"]);
const ACTIVE_CALL_STATUSES = new Set(["ringing", "ongoing"]);

// In-memory active call tracking: userId (string) -> callId (string)
const activeUserCallMap = new Map();
// In-memory ring timeout timers: callId (string) -> NodeJS.Timeout
const ringTimeoutsMap = new Map();

const formatPeerSummary = (userDoc) => {
  if (!userDoc) return null;
  const idStr = userDoc._id ? userDoc._id.toString() : String(userDoc.id || "");
  const fullName = userDoc.fullName || userDoc.name || "User";
  return {
    id: idStr,
    _id: idStr,
    fullName,
    name: fullName,
    userId: userDoc.userId || "",
    mobileNumber: userDoc.mobileNumber || null,
    avatarUrl: userDoc.avatarUrl || null,
  };
};

const clearRingTimeout = (callId) => {
  const key = String(callId);
  const timer = ringTimeoutsMap.get(key);
  if (timer) {
    clearTimeout(timer);
    ringTimeoutsMap.delete(key);
  }
};

const clearActiveUsersForCall = (call) => {
  if (!call) return;
  const callIdStr = call._id.toString();
  const callerKey = call.callerId?._id ? call.callerId._id.toString() : call.callerId?.toString();
  const receiverKey = call.receiverId?._id
    ? call.receiverId._id.toString()
    : call.receiverId?.toString();

  if (callerKey && activeUserCallMap.get(callerKey) === callIdStr) {
    activeUserCallMap.delete(callerKey);
  }
  if (receiverKey && activeUserCallMap.get(receiverKey) === callIdStr) {
    activeUserCallMap.delete(receiverKey);
  }
};

const formatCallLog = (callDoc, viewerUserId) => {
  const viewerStr = String(viewerUserId);
  const callerObj = callDoc.callerId && typeof callDoc.callerId === "object" && callDoc.callerId._id
    ? callDoc.callerId
    : null;
  const receiverObj = callDoc.receiverId && typeof callDoc.receiverId === "object" && callDoc.receiverId._id
    ? callDoc.receiverId
    : null;

  const callerIdStr = callerObj ? callerObj._id.toString() : String(callDoc.callerId);
  const isOutgoing = callerIdStr === viewerStr;
  const peerDoc = isOutgoing ? receiverObj : callerObj;

  return {
    id: callDoc._id.toString(),
    _id: callDoc._id.toString(),
    callType: callDoc.callType,
    status: callDoc.status,
    direction: isOutgoing ? "outgoing" : "incoming",
    isMissed:
      !isOutgoing &&
      (callDoc.status === "missed" || callDoc.status === "cancelled"),
    roomName: callDoc.roomName,
    durationSec: callDoc.durationSec || 0,
    initiatedAt: callDoc.initiatedAt || callDoc.createdAt,
    answeredAt: callDoc.answeredAt || null,
    endedAt: callDoc.endedAt || null,
    peer: formatPeerSummary(peerDoc),
  };
};

const buildRoomName = () => {
  return `tavra_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
};

const isUserBusyInCall = async (userId) => {
  const userKey = String(userId);
  const trackedCallId = activeUserCallMap.get(userKey);
  if (!trackedCallId) return false;

  const existing = await CallModel.findById(trackedCallId, "status").lean();
  if (existing && ACTIVE_CALL_STATUSES.has(existing.status)) {
    return true;
  }

  activeUserCallMap.delete(userKey);
  return false;
};

/**
 * Initiate a 1-to-1 voice or video call.
 */
const initiateCall = async ({
  callerId,
  receiverId,
  callType,
  io,
  ringTimeoutMs = DEFAULT_RING_TIMEOUT_MS,
}) => {
  const callerIdStr = String(callerId || "").trim();
  const receiverIdStr = String(receiverId || "").trim();
  const normalizedCallType = String(callType || "").trim().toLowerCase();
  console.log(
    `[CALL] 📞 initiateCall requested: caller=${callerIdStr}, receiver=${receiverIdStr}, callType=${normalizedCallType}`
  );

  if (!ALLOWED_CALL_TYPES.has(normalizedCallType)) {
    console.warn(`[CALL] ⚠️ Rejected initiateCall: invalid callType "${normalizedCallType}"`);
    return {
      success: false,
      statusCode: 400,
      message: "Invalid callType. Must be 'voice' or 'video'.",
    };
  }

  if (
    !mongoose.Types.ObjectId.isValid(callerIdStr) ||
    !mongoose.Types.ObjectId.isValid(receiverIdStr)
  ) {
    console.warn(`[CALL] ⚠️ Rejected initiateCall: invalid ObjectId(s)`);
    return {
      success: false,
      statusCode: 400,
      message: "Invalid callerId or receiverId format.",
    };
  }

  if (callerIdStr === receiverIdStr) {
    console.warn(`[CALL] ⚠️ Rejected initiateCall: self-call attempt by ${callerIdStr}`);
    return {
      success: false,
      statusCode: 400,
      message: "You cannot start a call with yourself.",
    };
  }

  const [caller, receiver] = await Promise.all([
    UserModel.findById(callerIdStr, "fullName userId mobileNumber avatarUrl").lean(),
    UserModel.findById(receiverIdStr, "fullName userId mobileNumber avatarUrl").lean(),
  ]);

  if (!caller || !receiver) {
    console.warn(`[CALL] ⚠️ Rejected initiateCall: callerFound=${Boolean(caller)}, receiverFound=${Boolean(receiver)}`);
    return {
      success: false,
      statusCode: 404,
      message: "Caller or receiver user not found.",
    };
  }

  if (await isUserBusyInCall(callerIdStr)) {
    console.warn(`[CALL] ⚠️ Caller ${callerIdStr} is already in active call ${activeUserCallMap.get(callerIdStr)}`);
    return {
      success: false,
      statusCode: 409,
      message: "You are already in an active call.",
    };
  }

  if (await isUserBusyInCall(receiverIdStr)) {
    console.log(`[CALL] 📵 Receiver ${receiverIdStr} is busy in active call ${activeUserCallMap.get(receiverIdStr)}`);
    const busyCall = await CallModel.create({
      callerId: callerIdStr,
      receiverId: receiverIdStr,
      callType: normalizedCallType,
      status: "busy",
      roomName: buildRoomName(),
      initiatedAt: new Date(),
      endedAt: new Date(),
      durationSec: 0,
    });

    if (io) {
      io.to(callerIdStr).emit("call:busy", {
        callId: busyCall._id.toString(),
        receiverId: receiverIdStr,
        callType: normalizedCallType,
        message: `${receiver.fullName || "User"} is currently on another call.`,
      });
    }

    return {
      success: false,
      statusCode: 409,
      reason: "busy",
      message: `${receiver.fullName || "User"} is currently on another call.`,
      callId: busyCall._id.toString(),
    };
  }

  const roomName = buildRoomName();
  const callDoc = await CallModel.create({
    callerId: callerIdStr,
    receiverId: receiverIdStr,
    callType: normalizedCallType,
    status: "ringing",
    roomName,
    initiatedAt: new Date(),
  });

  const callIdStr = callDoc._id.toString();
  activeUserCallMap.set(callerIdStr, callIdStr);
  activeUserCallMap.set(receiverIdStr, callIdStr);

  const callerSummary = formatPeerSummary(caller);
  const receiverSummary = formatPeerSummary(receiver);

  const callerLiveKit = await createCallParticipantToken({
    roomName,
    identity: callerIdStr,
    name: callerSummary.fullName,
    metadata: { userId: callerSummary.userId, callType: normalizedCallType },
  });
  console.log(
    `[CALL] ✅ Created call=${callIdStr} room=${roomName} livekitConfigured=${callerLiveKit.configured} hasCallerToken=${Boolean(callerLiveKit.token)}`
  );

  if (io) {
    const callerRoom = io.sockets.adapter.rooms.get(callerIdStr);
    const receiverRoom = io.sockets.adapter.rooms.get(receiverIdStr);
    const callerActiveSockets = callerRoom ? callerRoom.size : 0;
    const receiverActiveSockets = receiverRoom ? receiverRoom.size : 0;
    console.log(
      `[CALL] 📡 Socket presence: callerSockets=${callerActiveSockets}, receiverSockets=${receiverActiveSockets}`
    );

    io.to(callerIdStr).emit("call:outgoing", {
      callId: callIdStr,
      roomName,
      callType: normalizedCallType,
      status: "ringing",
      initiatedAt: callDoc.initiatedAt,
      livekit: callerLiveKit,
      peer: receiverSummary,
    });

    io.to(receiverIdStr).emit("call:incoming", {
      callId: callIdStr,
      roomName,
      callType: normalizedCallType,
      status: "ringing",
      initiatedAt: callDoc.initiatedAt,
      caller: callerSummary,
    });

    if (receiverActiveSockets === 0) {
      console.log(
        `[CALL] 🔔 Receiver ${receiverIdStr} has 0 active sockets; triggering incoming_call push notification`
      );
      sendCallPushNotification({
        callerId: callerIdStr,
        receiverId: receiverIdStr,
        callId: callIdStr,
        roomName,
        callType: normalizedCallType,
        caller,
      }).catch(() => { });
    } else {
      console.log(
        `[CALL] ⚡ Receiver ${receiverIdStr} is online (${receiverActiveSockets} socket(s)); emitted call:incoming via Socket.IO (push skipped)`
      );
    }
  } else {
    console.warn(`[CALL] ⚠️ io instance not provided to initiateCall for call=${callIdStr}`);
  }

  // Automatically mark unanswered calls as "missed" after ringTimeoutMs
  const timeoutHandle = setTimeout(async () => {
    try {
      ringTimeoutsMap.delete(callIdStr);
      const updated = await CallModel.findOneAndUpdate(
        { _id: callIdStr, status: "ringing" },
        { $set: { status: "missed", endedAt: new Date(), durationSec: 0 } },
        { new: true }
      );
      if (!updated) return;

      clearActiveUsersForCall(updated);
      console.log(`[CALL] ⏱️ Ring timeout expired -> marked call=${callIdStr} as missed`);
      if (io) {
        const missedPayload = {
          callId: callIdStr,
          roomName,
          callType: normalizedCallType,
          status: "missed",
          endedAt: updated.endedAt,
        };
        io.to(callerIdStr).emit("call:missed", missedPayload);
        io.to(receiverIdStr).emit("call:missed", missedPayload);
      }
    } catch (err) {
      console.error(`[CALL] ❌ Ring timeout error for ${callIdStr}:`, err.message);
    }
  }, ringTimeoutMs);

  if (typeof timeoutHandle.unref === "function") {
    timeoutHandle.unref();
  }
  ringTimeoutsMap.set(callIdStr, timeoutHandle);

  return {
    success: true,
    statusCode: 201,
    call: {
      id: callIdStr,
      roomName,
      callType: normalizedCallType,
      status: "ringing",
      initiatedAt: callDoc.initiatedAt,
      peer: receiverSummary,
    },
    livekit: callerLiveKit,
  };
};

/**
 * Accept an incoming ringing call.
 */
const acceptCall = async ({ callId, userId, io }) => {
  const userIdStr = String(userId || "").trim();
  if (!callId || !mongoose.Types.ObjectId.isValid(callId)) {
    return { success: false, statusCode: 400, message: "Invalid callId." };
  }

  const call = await CallModel.findById(callId);
  if (!call) {
    return { success: false, statusCode: 404, message: "Call not found." };
  }

  if (call.receiverId.toString() !== userIdStr) {
    return { success: false, statusCode: 403, message: "Only the receiver can accept this call." };
  }

  if (call.status !== "ringing") {
    return {
      success: false,
      statusCode: 409,
      message: `Cannot accept call in '${call.status}' state.`,
    };
  }

  clearRingTimeout(call._id);
  call.status = "ongoing";
  call.answeredAt = new Date();
  await call.save();

  const receiver = await UserModel.findById(userIdStr, "fullName userId").lean();
  const receiverLiveKit = await createCallParticipantToken({
    roomName: call.roomName,
    identity: userIdStr,
    name: receiver?.fullName || "User",
    metadata: { userId: receiver?.userId || "", callType: call.callType },
  });

  const callIdStr = call._id.toString();
  const callerIdStr = call.callerId.toString();
  const receiverIdStr = call.receiverId.toString();
  console.log(
    `[CALL] 🤝 Call accepted: callId=${callIdStr}, by=${userIdStr}, livekitConfigured=${receiverLiveKit.configured}, hasReceiverToken=${Boolean(receiverLiveKit.token)}`
  );

  if (io) {
    const basePayload = {
      callId: callIdStr,
      roomName: call.roomName,
      callType: call.callType,
      status: "ongoing",
      answeredAt: call.answeredAt,
      acceptedBy: receiverIdStr,
    };
    io.to(callerIdStr).emit("call:accepted", basePayload);
    io.to(receiverIdStr).emit("call:accepted", {
      ...basePayload,
      livekit: receiverLiveKit,
    });
  }

  return {
    success: true,
    statusCode: 200,
    callId: callIdStr,
    roomName: call.roomName,
    status: "ongoing",
    answeredAt: call.answeredAt,
    livekit: receiverLiveKit,
  };
};

/**
 * Reject an incoming ringing call.
 */
const rejectCall = async ({ callId, userId, io }) => {
  const userIdStr = String(userId || "").trim();
  if (!callId || !mongoose.Types.ObjectId.isValid(callId)) {
    return { success: false, statusCode: 400, message: "Invalid callId." };
  }

  const call = await CallModel.findById(callId);
  if (!call) {
    return { success: false, statusCode: 404, message: "Call not found." };
  }

  if (call.receiverId.toString() !== userIdStr) {
    return { success: false, statusCode: 403, message: "Only the receiver can reject this call." };
  }

  if (call.status !== "ringing") {
    return {
      success: false,
      statusCode: 409,
      message: `Cannot reject call in '${call.status}' state.`,
    };
  }

  clearRingTimeout(call._id);
  clearActiveUsersForCall(call);

  call.status = "rejected";
  call.endedAt = new Date();
  call.endedBy = userIdStr;
  call.durationSec = 0;
  await call.save();

  const payload = {
    callId: call._id.toString(),
    roomName: call.roomName,
    callType: call.callType,
    status: "rejected",
    rejectedBy: userIdStr,
    endedAt: call.endedAt,
  };
  console.log(`[CALL] ❌ Call rejected: callId=${payload.callId}, by=${userIdStr}`);

  if (io) {
    io.to(call.callerId.toString()).emit("call:rejected", payload);
    io.to(call.receiverId.toString()).emit("call:rejected", payload);
  }

  return { success: true, statusCode: 200, ...payload };
};

/**
 * End an ongoing call or cancel an outgoing ringing call.
 */
const endCall = async ({ callId, userId, io }) => {
  const userIdStr = String(userId || "").trim();
  if (!callId || !mongoose.Types.ObjectId.isValid(callId)) {
    return { success: false, statusCode: 400, message: "Invalid callId." };
  }

  const call = await CallModel.findById(callId);
  if (!call) {
    return { success: false, statusCode: 404, message: "Call not found." };
  }

  const callerIdStr = call.callerId.toString();
  const receiverIdStr = call.receiverId.toString();
  if (callerIdStr !== userIdStr && receiverIdStr !== userIdStr) {
    return { success: false, statusCode: 403, message: "Not authorized for this call." };
  }

  if (!ACTIVE_CALL_STATUSES.has(call.status)) {
    clearActiveUsersForCall(call);
    return {
      success: false,
      statusCode: 409,
      message: `Call already finished with status '${call.status}'.`,
    };
  }

  clearRingTimeout(call._id);
  clearActiveUsersForCall(call);

  const now = new Date();
  const wasRinging = call.status === "ringing";
  const durationSec =
    !wasRinging && call.answeredAt
      ? Math.max(0, Math.round((now.getTime() - new Date(call.answeredAt).getTime()) / 1000))
      : 0;

  call.status = wasRinging ? "cancelled" : "ended";
  call.endedAt = now;
  call.endedBy = userIdStr;
  call.durationSec = durationSec;
  await call.save();

  const payload = {
    callId: call._id.toString(),
    roomName: call.roomName,
    callType: call.callType,
    status: call.status,
    durationSec,
    endedBy: userIdStr,
    endedAt: call.endedAt,
  };
  console.log(
    `[CALL] 📴 Call finished: callId=${payload.callId}, status=${payload.status}, durationSec=${durationSec}, endedBy=${userIdStr}`
  );

  if (io) {
    io.to(callerIdStr).emit("call:ended", payload);
    io.to(receiverIdStr).emit("call:ended", payload);
  }

  return { success: true, statusCode: 200, ...payload };
};

/**
 * Clean up any active call if a user's last active socket disconnects unexpectedly.
 */
const handleUserDisconnectCallCleanup = async ({ userId, io }) => {
  const userIdStr = String(userId || "").trim();
  const activeCallId = activeUserCallMap.get(userIdStr);
  if (!activeCallId) return;

  console.log(
    `[CALL] 🔌 Cleaning up active call=${activeCallId} after user ${userIdStr} disconnected`
  );
  await endCall({ callId: activeCallId, userId: userIdStr, io });
};

/**
 * Issue or refresh a LiveKit token for an active call participant.
 */
const getCallTokenForParticipant = async ({ callId, userId }) => {
  const userIdStr = String(userId || "").trim();
  if (!callId || !mongoose.Types.ObjectId.isValid(callId)) {
    return { success: false, statusCode: 400, message: "Invalid callId." };
  }

  const call = await CallModel.findById(callId).lean();
  if (!call) {
    return { success: false, statusCode: 404, message: "Call not found." };
  }

  const callerIdStr = call.callerId.toString();
  const receiverIdStr = call.receiverId.toString();
  if (callerIdStr !== userIdStr && receiverIdStr !== userIdStr) {
    return { success: false, statusCode: 403, message: "Not authorized for this call." };
  }

  if (!ACTIVE_CALL_STATUSES.has(call.status)) {
    return {
      success: false,
      statusCode: 409,
      message: `Cannot issue token for call with status '${call.status}'.`,
    };
  }

  const user = await UserModel.findById(userIdStr, "fullName userId").lean();
  const livekit = await createCallParticipantToken({
    roomName: call.roomName,
    identity: userIdStr,
    name: user?.fullName || "User",
    metadata: { userId: user?.userId || "", callType: call.callType },
  });
  console.log(
    `[CALL] 🎟️ Token issued for call=${call._id.toString()}, user=${userIdStr}, configured=${livekit.configured}, hasToken=${Boolean(livekit.token)}`
  );

  return {
    success: true,
    statusCode: 200,
    callId: call._id.toString(),
    roomName: call.roomName,
    callType: call.callType,
    status: call.status,
    livekit,
  };
};

module.exports = {
  initiateCall,
  acceptCall,
  rejectCall,
  endCall,
  handleUserDisconnectCallCleanup,
  getCallTokenForParticipant,
  formatCallLog,
};
