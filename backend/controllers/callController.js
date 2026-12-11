const mongoose = require("mongoose");
const CallModel = require("../model/callModel");
const {
  formatCallLog,
  getCallTokenForParticipant,
  initiateCall,
} = require("../services/callService");

/**
 * GET /calls
 * Fetch authenticated user's call history (most recent first).
 */
const getCallHistory = async (req, res) => {
  try {
    const currentUserId = req.user?.userId || req.user?.id;
    if (!currentUserId || !mongoose.Types.ObjectId.isValid(currentUserId)) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized: Invalid user session",
      });
    }

    const limitParam = Number(req.query?.limit);
    const limit = Number.isFinite(limitParam)
      ? Math.min(100, Math.max(1, limitParam))
      : 50;

    const calls = await CallModel.find({
      $or: [{ callerId: currentUserId }, { receiverId: currentUserId }],
    })
      .sort({ initiatedAt: -1 })
      .limit(limit)
      .populate("callerId", "fullName userId mobileNumber avatarUrl")
      .populate("receiverId", "fullName userId mobileNumber avatarUrl")
      .lean();

    const formatted = calls.map((doc) => formatCallLog(doc, currentUserId));
    console.log(`[CALLS API] 📜 GET /calls for user=${currentUserId} -> ${formatted.length} record(s)`);

    return res.status(200).json({
      success: true,
      data: formatted,
    });
  } catch (error) {
    console.error("[CALLS API] ❌ Failed to fetch call history:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch call history",
      error: error.message,
    });
  }
};

/**
 * POST /calls/token
 * Issue or refresh a LiveKit room token for an active call the user participates in.
 */
const issueCallToken = async (req, res) => {
  try {
    const currentUserId = req.user?.userId || req.user?.id;
    if (!currentUserId || !mongoose.Types.ObjectId.isValid(currentUserId)) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized: Invalid user session",
      });
    }

    const { callId } = req.body || {};
    console.log(`[CALLS API] 🎟️ POST /calls/token by user=${currentUserId} for callId=${callId}`);
    const result = await getCallTokenForParticipant({
      callId,
      userId: currentUserId,
    });

    if (!result.success) {
      console.warn(
        `[CALLS API] ⚠️ POST /calls/token failed (status=${result.statusCode || 400}) for callId=${callId}: ${result.message}`
      );
      return res.status(result.statusCode || 400).json({
        success: false,
        message: result.message,
      });
    }

    console.log(
      `[CALLS API] ✅ POST /calls/token succeeded for callId=${result.callId}, callStatus=${result.status}, livekitConfigured=${Boolean(result.livekit?.configured)}`
    );

    return res.status(200).json({
      success: true,
      callId: result.callId,
      roomName: result.roomName,
      callType: result.callType,
      status: result.status,
      livekit: result.livekit,
    });
  } catch (error) {
    console.error("[CALLS API] ❌ Failed to issue call token:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to issue call token",
      error: error.message,
    });
  }
};

/**
 * POST /calls/initiate
 * REST fallback for initiating a call (in addition to Socket.IO `call:initiate`).
 */
const startCall = async (req, res) => {
  try {
    const currentUserId = req.user?.userId || req.user?.id;
    if (!currentUserId || !mongoose.Types.ObjectId.isValid(currentUserId)) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized: Invalid user session",
      });
    }

    const { receiverId, callType } = req.body || {};
    console.log(`[CALLS API] 📞 POST /calls/initiate by user=${currentUserId} -> receiver=${receiverId} (${callType})`);
    const io = req.app?.get("io");
    const result = await initiateCall({
      callerId: currentUserId,
      receiverId,
      callType,
      io,
    });

    if (!result.success) {
      console.warn(
        `[CALLS API] ⚠️ POST /calls/initiate failed (status=${result.statusCode || 400}, reason=${result.reason || "none"}): ${result.message}`
      );
      return res.status(result.statusCode || 400).json({
        success: false,
        reason: result.reason,
        callId: result.callId,
        message: result.message,
      });
    }

    console.log(
      `[CALLS API] ✅ POST /calls/initiate created call=${result.call?.id}, livekitConfigured=${Boolean(result.livekit?.configured)}`
    );

    return res.status(201).json({
      success: true,
      call: result.call,
      livekit: result.livekit,
    });
  } catch (error) {
    console.error("[CALLS API] ❌ Failed to initiate call:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to initiate call",
      error: error.message,
    });
  }
};

module.exports = {
  getCallHistory,
  issueCallToken,
  startCall,
};
