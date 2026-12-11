const express = require("express");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const connection = require("./config/db");
const authRoute = require("./routes/authRoute");
const mobileAuthRoute = require("./routes/mobileAuthRoute");
const userRoute = require("./routes/userRoute");
const productRouter = require("./routes/productRoute");
const messageRoute = require("./routes/messageRoute");
const callRoute = require("./routes/callRoute");
const statusRoute = require("./routes/statusRoute");
const aiRoute = require("./routes/aiRoute");
const CallModel = require("./model/callModel");
const MessageModel = require("./model/messageModel");
const UserModel = require("./model/userModel");
const { formatMessagePayload } = require("./utils/messageFormatter");
const { deleteMessageAction, reactMessageAction } = require("./services/messageActions");
const { sendMessagePushNotification } = require("./services/pushService");
const {
  initiateCall,
  acceptCall,
  rejectCall,
  endCall,
  handleUserDisconnectCallCleanup,
  syncPendingIncomingCallOnConnect,
} = require("./services/callService");

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 3690;

// In-memory tracking of active socket connections per user ID
// Key: userId (string) -> Value: Set of active socket IDs (Set<string>)
const userSocketsMap = new Map();

// Helper to determine if a user currently has any active socket connection
const isUserOnline = (userId) => {
  const sockets = userSocketsMap.get(userId);
  return Boolean(sockets && sockets.size > 0);
};

// Make isUserOnline accessible to Express routes and controllers
app.set("isUserOnline", isUserOnline);

// Socket.IO server with CORS enabled and responsive ping timeouts for killed clients
const io = new Server(server, {
  pingInterval: 10000,
  pingTimeout: 5000,
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
});

// Expose Socket.IO instance to Express routes & controllers
app.set("io", io);

// Middlewares
app.use(cors());
app.use(express.json());
app.use("/uploads", (req, res, next) => {
  const mediaPath = req.originalUrl;
  res.on("finish", () => {
    console.log(
      `[MEDIA DOWNLOAD] ${res.statusCode} ${mediaPath} (${res.getHeader("content-length") || 0} bytes)`
    );
  });
  next();
}, express.static(path.join(__dirname, "uploads")));

// Health check endpoints
app.get("/", (req, res) => {
  res.status(200).json({
    message: "TAVRA Backend API is running",
    status: "active",
  });
});

app.get("/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    message: "Server is healthy",
    timestamp: new Date().toISOString(),
  });
});

// Authentication and Application Routes
app.use("/auth", authRoute);
app.use("/mobile-auth", mobileAuthRoute);
app.use("/user", userRoute);
app.use("/messages", messageRoute);
app.use("/message", messageRoute);
app.use("/calls", callRoute);
app.use("/call", callRoute);
app.use("/statuses", statusRoute);
app.use("/status", statusRoute);
app.use("/ai", aiRoute);
app.use("/product", productRouter);

// JSON error handler (e.g. Multer upload errors)
app.use((err, _req, res, _next) => {
  console.error("[EXPRESS ERROR]", err?.message || err);
  return res.status(err?.status || 400).json({
    success: false,
    message: err?.message || "Unexpected server error",
  });
});

// -------------------------------------------------------------
// Socket.IO JWT Authentication Middleware
// -------------------------------------------------------------
// Verifies the user's JWT token during the Socket.IO handshake.
// We do not blindly trust any sender ID sent by the client.
io.use((socket, next) => {
  const token =
    socket.handshake.auth?.token ||
    socket.handshake.headers?.authorization;

  if (!token) {
    console.warn(`[SOCKET AUTH] ⚠️ Connection rejected: No JWT token provided (Socket ID: ${socket.id})`);
    return next(new Error("Authentication error: No token provided"));
  }

  try {
    const tokenPart = token.includes(" ") ? token.split(" ")[1] : token;
    const secret = process.env.JWT_SECRET || "arpit123";
    const decoded = jwt.verify(tokenPart, secret);

    if (!decoded || !decoded.userId) {
      console.warn(`[SOCKET AUTH] ⚠️ Connection rejected: Missing userId in token payload (Socket ID: ${socket.id})`);
      return next(new Error("Authentication error: Invalid user token"));
    }

    // Attach verified user information to the socket
    socket.user = decoded;
    socket.userId = decoded.userId.toString();
    next();
  } catch (error) {
    console.warn(`[SOCKET AUTH] ⚠️ Connection rejected: ${error.message} (Socket ID: ${socket.id})`);
    return next(new Error("Authentication error: Invalid or expired token"));
  }
});

// -------------------------------------------------------------
// Socket.IO Private Messaging Connection Event
// -------------------------------------------------------------
io.on("connection", (socket) => {
  const userId = socket.userId;
  const userName = socket.user?.name || "User";
  console.log(`[SOCKET] 👤 Connected: ${userName} (${userId}) [Socket ID: ${socket.id}]`);

  // Each user joins their own private room immediately
  socket.join(userId);
  console.log(`[SOCKET] 🔒 User "${userId}" joined private room "${userId}"`);

  // Multi-connection tracking per authenticated user ID
  if (!userSocketsMap.has(userId)) {
    userSocketsMap.set(userId, new Set());
  }
  const userSockets = userSocketsMap.get(userId);
  const wasOffline = userSockets.size === 0;
  userSockets.add(socket.id);

  // Background updates for user online status and auto-delivering pending messages
  (async () => {
    if (wasOffline) {
      try {
        const updatedUser = await UserModel.findByIdAndUpdate(
          userId,
          { isOnline: true },
          { new: true, select: "showLastSeen" }
        );
        console.log(`[SOCKET STATUS] 🟢 User "${userName}" (${userId}) is now ONLINE`);

        // Notify other connected users about online status change only if showLastSeen is enabled
        if (updatedUser?.showLastSeen !== false) {
          io.emit("user_status_change", {
            userId: userId,
            isOnline: true,
            lastSeen: null,
          });
        }
      } catch (err) {
        console.error(`[SOCKET STATUS] ❌ Failed to update online status for ${userId}:`, err.message);
      }
    } else {
      console.log(
        `[SOCKET STATUS] ℹ️ User "${userName}" (${userId}) connected additional socket (Active count: ${userSockets.size})`
      );
    }

    // Auto-deliver any pending messages sent to this user while offline (Requirement 4 & 6)
    try {
      const pendingUndelivered = await MessageModel.find({
        receiverId: userId,
        status: "sent",
      });

      if (pendingUndelivered.length > 0) {
        await MessageModel.updateMany(
          { receiverId: userId, status: "sent" },
          { $set: { status: "delivered" } }
        );
        console.log(
          `[SOCKET DB] 📦 Automatically marked ${pendingUndelivered.length} message(s) as "delivered" for newly connected user ${userId}`
        );

        // Group by sender to notify each in their private room
        const senderGroup = new Map();
        for (const m of pendingUndelivered) {
          const sId = m.senderId.toString();
          if (!senderGroup.has(sId)) senderGroup.set(sId, []);
          senderGroup.get(sId).push(m._id.toString());
        }

        for (const [sId, msgIds] of senderGroup.entries()) {
          const senderSockets = io.sockets.adapter.rooms.get(sId)?.size || 0;
          io.to(sId).emit("messages_delivered", {
            senderId: sId,
            receiverId: userId,
            messageIds: msgIds,
            status: "delivered",
          });
          console.log(
            `[TICK] ✓✓ Emitted "messages_delivered" on reconnect: sender=${sId} (sockets=${senderSockets}), receiver=${userId}, count=${msgIds.length}`
          );
        }
      }
    } catch (err) {
      console.error("[SOCKET DB] ❌ Failed to update pending undelivered messages on connection:", err.message);
    }

    // Re-emit any pending ringing incoming call to newly connected receiver socket
    try {
      await syncPendingIncomingCallOnConnect({ userId, socket });
    } catch (err) {
      console.error("[CALL] ❌ Failed to sync pending incoming call on connection:", err.message);
    }
  })();

  // Handle client request for a contact's current online/offline & last seen status
  socket.on("get_user_status", async (data) => {
    const targetUserId = data?.userId;
    if (!targetUserId || !mongoose.Types.ObjectId.isValid(targetUserId)) {
      return;
    }

    try {
      const user = await UserModel.findById(
        targetUserId,
        "isOnline lastSeen fullName userId avatarUrl about showLastSeen"
      );
      if (!user) return;

      const showLastSeen = user.showLastSeen !== false;
      const online = showLastSeen ? isUserOnline(targetUserId) : false;
      socket.emit("user_status", {
        userId: targetUserId,
        fullName: user.fullName || user.name,
        name: user.fullName || user.name,
        isOnline: online,
        lastSeen: showLastSeen && user.lastSeen ? user.lastSeen.toISOString() : null,
        avatarUrl: user.avatarUrl || null,
        about: user.about || "Hey there! I am using TAVRA.",
      });
    } catch (err) {
      console.error(`[SOCKET] ❌ Failed to fetch user status for ${targetUserId}:`, err.message);
    }
  });

  // Handle incoming private message with MongoDB persistence
  socket.on("send_message", async (messageData) => {
    console.log(`[SOCKET] 📨 Incoming message from ${userId}:`, {
      messageType: messageData?.messageType || "text",
      receiverId: messageData?.receiverId || messageData?.recipientId,
      mediaUrl: messageData?.mediaUrl || null,
      fileName: messageData?.fileName || null,
      fileSize: messageData?.fileSize ?? null,
      mimeType: messageData?.mimeType || null,
      clientTempId: messageData?.clientTempId || messageData?.id || messageData?._id,
    });

    const allowedTypes = new Set(["text", "image", "file", "audio"]);
    const messageType = allowedTypes.has(messageData?.messageType)
      ? messageData.messageType
      : "text";
    const text = messageData?.text ? String(messageData.text).trim() : "";
    const mediaUrl = messageData?.mediaUrl ? String(messageData.mediaUrl).trim() : null;
    const receiverId = messageData?.receiverId || messageData?.recipientId;
    const clientTempId = messageData?.clientTempId || messageData?.id || messageData?._id;

    // 1. Validate required fields
    if (messageType === "text" && !text) {
      console.warn(`[SOCKET] ⚠️ Message rejected from ${userId}: text is empty`);
      socket.emit("message_error", { message: "Message text cannot be empty", clientTempId });
      return;
    }

    if (messageType !== "text" && !mediaUrl) {
      console.warn(`[SOCKET] ⚠️ Media message rejected from ${userId}: mediaUrl is missing`);
      socket.emit("message_error", { message: "Media URL is required for media messages", clientTempId });
      return;
    }

    if (!receiverId) {
      console.warn(`[SOCKET] ⚠️ Message rejected from ${userId}: Missing receiverId`);
      socket.emit("message_error", { message: "receiverId is required", clientTempId });
      return;
    }

    // Validate ID format
    if (!mongoose.Types.ObjectId.isValid(socket.userId) || !mongoose.Types.ObjectId.isValid(receiverId)) {
      console.warn(`[SOCKET] ⚠️ Message rejected: Invalid ObjectId format (sender: ${socket.userId}, receiver: ${receiverId})`);
      socket.emit("message_error", { message: "Invalid user ID format", clientTempId });
      return;
    }

    let replyToPayload = null;
    if (messageData?.replyTo?.messageId && mongoose.Types.ObjectId.isValid(messageData.replyTo.messageId)) {
      replyToPayload = {
        messageId: messageData.replyTo.messageId,
        senderId: mongoose.Types.ObjectId.isValid(messageData.replyTo.senderId)
          ? messageData.replyTo.senderId
          : undefined,
        senderName: messageData.replyTo.senderName ? String(messageData.replyTo.senderName).slice(0, 120) : "",
        text: messageData.replyTo.text ? String(messageData.replyTo.text).slice(0, 500) : "",
        messageType: allowedTypes.has(messageData.replyTo.messageType)
          ? messageData.replyTo.messageType
          : "text",
      };
    }

    const cleanWaveform = Array.isArray(messageData?.waveform)
      ? messageData.waveform
          .slice(0, 60)
          .map((v) => Math.max(0.05, Math.min(1, Number(v) || 0.1)))
      : undefined;

    try {
      // 2. Save message to MongoDB with status "sent"
      const newMessage = new MessageModel({
        senderId: socket.userId,
        receiverId: receiverId,
        text: text,
        messageType,
        mediaUrl,
        fileName: messageData?.fileName ? String(messageData.fileName).slice(0, 255) : null,
        fileSize: typeof messageData?.fileSize === "number" ? messageData.fileSize : null,
        mimeType: messageData?.mimeType ? String(messageData.mimeType).slice(0, 120) : null,
        audioDuration: typeof messageData?.audioDuration === "number" ? messageData.audioDuration : null,
        waveform: cleanWaveform,
        replyTo: replyToPayload,
        isForwarded: Boolean(messageData?.isForwarded),
        status: "sent",
        createdAt: messageData?.createdAt ? new Date(messageData.createdAt) : new Date(),
      });

      const savedMessage = await newMessage.save();
      console.log(
        `[TICK] ✓ Message saved status="sent": id=${savedMessage._id}, clientTempId=${clientTempId || "none"}, sender=${socket.userId}, receiver=${receiverId}`
      );

      // 3. Prepare payload for real-time delivery
      const messagePayload = formatMessagePayload(savedMessage, {
        clientTempId: clientTempId ? String(clientTempId) : undefined,
      });

      // Confirm to sender that message is saved with DB ID and status "sent"
      socket.emit("message_sent", messagePayload);

      // 4. Deliver ONLY to receiver's private room after successful save (also sync other sender devices)
      let senderProfile = null;
      if (messagePayload.receiverId !== socket.userId) {
        senderProfile = await UserModel.findById(
          socket.userId,
          "fullName userId email avatarUrl about"
        ).lean();

        if (senderProfile) {
          messagePayload.senderName = senderProfile.fullName || "New Message";
          messagePayload.senderEmail = senderProfile.email || "";
          messagePayload.senderAvatar = senderProfile.avatarUrl || "";
          messagePayload.senderAbout = senderProfile.about || "";
          messagePayload.senderHandle = senderProfile.userId || "";
        }

        const receiverSocketCount =
          io.sockets.adapter.rooms.get(messagePayload.receiverId)?.size || 0;
        io.to(messagePayload.receiverId).emit("receive_message", messagePayload);
        console.log(
          `[MEDIA DELIVERY] Emitted message=${messagePayload._id} type=${messagePayload.messageType} receiver=${messagePayload.receiverId} receiverSockets=${receiverSocketCount} mediaUrl=${messagePayload.mediaUrl || "none"} fileName=${messagePayload.fileName || "none"} mimeType=${messagePayload.mimeType || "none"}`
        );
      }

      // Log delivery status & send push notification if receiver is offline/backgrounded
      const receiverRoom = io.sockets.adapter.rooms.get(messagePayload.receiverId);
      const activeCount = receiverRoom ? receiverRoom.size : 0;
      if (activeCount > 0) {
        console.log(
          `[SOCKET] ✉️ Delivered to room "${messagePayload.receiverId}" (${activeCount} active socket(s))`
        );
        // Fallback for killed/backgrounded apps whose TCP socket has not yet timed out:
        // if receiver does not acknowledge delivery within 2.5s, dispatch remote push.
        if (messagePayload.receiverId !== socket.userId) {
          const fallbackTimer = setTimeout(async () => {
            try {
              const latest = await MessageModel.findById(savedMessage._id)
                .select("status")
                .lean();
              if (latest && latest.status === "sent") {
                console.log(
                  `[PUSH] ⏱️ Message ${savedMessage._id} still "sent" after 2500ms (stale/killed socket suspected for receiver=${messagePayload.receiverId}); dispatching push fallback`
                );
                await sendMessagePushNotification({
                  senderId: socket.userId,
                  receiverId: messagePayload.receiverId,
                  messagePayload,
                  savedMessage,
                  sender: senderProfile,
                });
              }
            } catch (fallbackErr) {
              console.error(
                `[PUSH] ❌ Undelivered fallback check failed for message ${savedMessage._id}:`,
                fallbackErr.message
              );
            }
          }, 2500);
          if (typeof fallbackTimer.unref === "function") {
            fallbackTimer.unref();
          }
        }
      } else {
        console.log(
          `[SOCKET] ℹ️ Receiver "${messagePayload.receiverId}" is offline; message saved safely in MongoDB as "sent"`
        );
        if (messagePayload.receiverId !== socket.userId) {
          sendMessagePushNotification({
            senderId: socket.userId,
            receiverId: messagePayload.receiverId,
            messagePayload,
            savedMessage,
            sender: senderProfile,
          }).catch((pushErr) => {
            console.error("[PUSH] ❌ Offline message push failed:", pushErr?.message || pushErr);
          });
        }
      }
    } catch (dbError) {
      // 5. Handle database errors properly: do NOT deliver message if MongoDB saving fails
      console.error(`[SOCKET DB] ❌ Failed to save message to MongoDB:`, dbError.message);
      socket.emit("message_error", {
        message: "Failed to save message to database",
        error: dbError.message,
        clientTempId,
      });
    }
  });

  // Handle message deletion ("for_me" or "for_everyone")
  socket.on("delete_message", async (data) => {
    try {
      const result = await deleteMessageAction({
        messageId: data?.messageId,
        userId: socket.userId,
        deleteType: data?.deleteType || "for_me",
        io,
      });

      if (!result.success) {
        socket.emit("message_error", { message: result.message });
      }
    } catch (err) {
      console.error("[SOCKET DB] ❌ Error deleting message:", err.message);
      socket.emit("message_error", { message: "Failed to delete message", error: err.message });
    }
  });

  // Handle emoji reaction toggle/update on a message
  socket.on("react_message", async (data) => {
    try {
      const result = await reactMessageAction({
        messageId: data?.messageId,
        userId: socket.userId,
        emoji: data?.emoji,
        io,
      });

      if (!result.success) {
        socket.emit("message_error", { message: result.message });
      }
    } catch (err) {
      console.error("[SOCKET DB] ❌ Error reacting to message:", err.message);
      socket.emit("message_error", { message: "Failed to update reaction", error: err.message });
    }
  });

  // Handle message delivery acknowledgement from receiver (Requirement 4 & 6)
  socket.on("message_delivered", async (data) => {
    const messageId = data?.messageId;
    if (!messageId || !mongoose.Types.ObjectId.isValid(messageId)) return;

    try {
      // Security Check (Requirement 10 & 11): Only genuine receiver can acknowledge delivery
      const message = await MessageModel.findOne({
        _id: messageId,
        receiverId: socket.userId,
      });

      if (!message) return;

      // Only transition forward from "sent" to "delivered"
      if (message.status === "sent") {
        message.status = "delivered";
        await message.save();
        const senderIdStr = message.senderId.toString();
        const senderSockets = io.sockets.adapter.rooms.get(senderIdStr)?.size || 0;
        console.log(
          `[TICK] ✓✓ Message ${messageId} marked "delivered" (sender=${senderIdStr}, receiver=${socket.userId}, senderSockets=${senderSockets})`
        );

        // Notify sender in their private room (Requirement 7)
        io.to(senderIdStr).emit("message_status_update", {
          messageId: message._id.toString(),
          status: "delivered",
          senderId: senderIdStr,
          receiverId: message.receiverId.toString(),
        });
      } else {
        console.log(
          `[TICK] ℹ️ Ignored "message_delivered" for ${messageId}: already status="${message.status}"`
        );
      }
    } catch (err) {
      console.error("[SOCKET DB] ❌ Error marking message delivered:", err.message);
    }
  });

  // Handle messages marked as seen when receiver views conversation (Requirement 5, 6 & 7)
  socket.on("mark_messages_seen", async (data) => {
    const contactId = data?.contactId;
    const specificMessageId = data?.messageId;

    try {
      // Security Check (Requirement 10 & 11): Authenticated user is the receiver
      const query = {
        receiverId: socket.userId,
        status: { $ne: "seen" },
      };

      if (specificMessageId && mongoose.Types.ObjectId.isValid(specificMessageId)) {
        query._id = specificMessageId;
      } else if (contactId && mongoose.Types.ObjectId.isValid(contactId)) {
        query.senderId = contactId;
      } else {
        return;
      }

      const unreadMessages = await MessageModel.find(query);
      if (unreadMessages.length === 0) {
        console.log(
          `[TICK] ℹ️ mark_messages_seen: no unread messages for receiver=${socket.userId}, contact=${contactId || "n/a"}`
        );
        return;
      }

      const messageIds = unreadMessages.map((m) => m._id.toString());
      const senderIds = [...new Set(unreadMessages.map((m) => m.senderId.toString()))];

      // Respect receiver's read receipts privacy setting before updating & notifying senders
      const reader = await UserModel.findById(socket.userId, "showReadReceipts").lean();
      const showReadReceipts = reader?.showReadReceipts !== false;

      await MessageModel.updateMany(
        { _id: { $in: unreadMessages.map((m) => m._id) } },
        {
          $set: {
            status: "seen",
            readReceiptSuppressed: !showReadReceipts,
          },
        }
      );
      console.log(
        `[TICK] 👁️ Marked ${messageIds.length} message(s) as "seen" (receiver=${socket.userId}, showReadReceipts=${showReadReceipts}, senders=${senderIds.join(",")})`
      );

      if (showReadReceipts) {
        for (const sId of senderIds) {
          const senderSockets = io.sockets.adapter.rooms.get(sId)?.size || 0;
          io.to(sId).emit("messages_seen", {
            byUserId: socket.userId,
            senderId: sId,
            receiverId: socket.userId,
            messageIds: messageIds,
            status: "seen",
          });
          console.log(
            `[TICK] 🔵 Emitted "messages_seen" to sender=${sId} (sockets=${senderSockets}, count=${messageIds.length})`
          );
        }
      }
    } catch (err) {
      console.error("[SOCKET DB] ❌ Error marking messages seen:", err.message);
    }
  });

  // Handle typing indicator start
  socket.on("typing_start", (data) => {
    const receiverId = data?.receiverId || data?.recipientId;
    if (!receiverId || !mongoose.Types.ObjectId.isValid(receiverId)) return;

    // Securely deliver typing status to recipient's private room using verified socket.userId
    io.to(receiverId.toString()).emit("user_typing", {
      senderId: socket.userId,
      isTyping: true,
    });
  });

  // Handle typing indicator stop
  socket.on("typing_stop", (data) => {
    const receiverId = data?.receiverId || data?.recipientId;
    if (!receiverId || !mongoose.Types.ObjectId.isValid(receiverId)) return;

    // Securely deliver stop typing status to recipient's private room using verified socket.userId
    io.to(receiverId.toString()).emit("user_typing", {
      senderId: socket.userId,
      isTyping: false,
    });
  });

  // -------------------------------------------------------------
  // Voice & Video Call Signaling Events (Socket.IO)
  // -------------------------------------------------------------
  const runCallAction = async (actionFn, payload, ack, errorEventMessage) => {
    try {
      const result = await actionFn();
      if (!result.success) {
        console.warn(
          `[CALL SOCKET] ⚠️ Action failed for user=${socket.userId} (socket=${socket.id}): status=${result.statusCode || 400}, reason=${result.reason || "none"}, callId=${result.callId || payload?.callId || "none"}, message=${result.message || errorEventMessage}`
        );
        socket.emit("call:error", {
          message: result.message || errorEventMessage,
          reason: result.reason,
          callId: result.callId || payload?.callId,
        });
      }
      if (typeof ack === "function") ack(result);
    } catch (err) {
      console.error(`[CALL SOCKET] ❌ ${errorEventMessage}:`, err.message);
      const errRes = { success: false, message: errorEventMessage, error: err.message };
      socket.emit("call:error", errRes);
      if (typeof ack === "function") ack(errRes);
    }
  };

  socket.on("call:initiate", (data, ack) => {
    const targetId = data?.receiverId || data?.toUserId;
    console.log(
      `[CALL SOCKET] 📞 Received "call:initiate" from ${socket.userId} (socket=${socket.id}) -> receiver=${targetId}, type=${data?.callType}`
    );
    runCallAction(
      () =>
        initiateCall({
          callerId: socket.userId,
          receiverId: targetId,
          callType: data?.callType,
          io,
        }),
      data,
      ack,
      "Failed to initiate call"
    );
  });

  socket.on("call:accept", (data, ack) => {
    console.log(
      `[CALL SOCKET] 🤝 Received "call:accept" from ${socket.userId} (socket=${socket.id}) for callId=${data?.callId}`
    );
    runCallAction(
      () => acceptCall({ callId: data?.callId, userId: socket.userId, io }),
      data,
      ack,
      "Failed to accept call"
    );
  });

  socket.on("call:reject", (data, ack) => {
    console.log(
      `[CALL SOCKET] ❌ Received "call:reject" from ${socket.userId} (socket=${socket.id}) for callId=${data?.callId}`
    );
    runCallAction(
      () => rejectCall({ callId: data?.callId, userId: socket.userId, io }),
      data,
      ack,
      "Failed to reject call"
    );
  });

  socket.on("call:end", (data, ack) => {
    console.log(
      `[CALL SOCKET] 📴 Received "call:end" from ${socket.userId} (socket=${socket.id}) for callId=${data?.callId}`
    );
    runCallAction(
      () => endCall({ callId: data?.callId, userId: socket.userId, io }),
      data,
      ack,
      "Failed to end call"
    );
  });

  socket.on("disconnect", async (reason) => {
    console.log(`[SOCKET] 🚪 Disconnected: ${userName} (${userId}) [Socket ID: ${socket.id}] [Reason: ${reason}]`);

    const activeSockets = userSocketsMap.get(userId);
    if (activeSockets) {
      activeSockets.delete(socket.id);

      // Requirement 8: Only mark offline if NO OTHER active connection still exists for this user!
      if (activeSockets.size === 0) {
        userSocketsMap.delete(userId);
        const lastSeenDate = new Date();

        try {
          await handleUserDisconnectCallCleanup({ userId, io });

          // Store the lastSeen timestamp and isOnline=false in MongoDB
          const updatedUser = await UserModel.findByIdAndUpdate(
            userId,
            {
              isOnline: false,
              lastSeen: lastSeenDate,
            },
            { new: true, select: "showLastSeen" }
          );

          console.log(
            `[SOCKET STATUS] 🔴 User "${userName}" (${userId}) has no remaining active sockets. Marked OFFLINE (lastSeen: ${lastSeenDate.toISOString()})`
          );

          // Broadcast offline status change to all other connected clients
          io.emit("user_status_change", {
            userId: userId,
            isOnline: false,
            lastSeen:
              updatedUser?.showLastSeen !== false ? lastSeenDate.toISOString() : null,
          });
        } catch (err) {
          console.error(`[SOCKET STATUS] ❌ Failed to update offline status for ${userId}:`, err.message);
        }
      } else {
        console.log(
          `[SOCKET STATUS] 🟡 User "${userName}" (${userId}) closed socket ${socket.id}, but still has ${activeSockets.size} active connection(s). Remains ONLINE.`
        );
      }
    }
  });
});

// Start Server and connect to Database
server.listen(PORT, async () => {
  console.log(`Server is running on port ${PORT}`);

  try {
    await connection();

    // Reset any stale isOnline statuses from previous server run to ensure clean state
    await UserModel.updateMany({ isOnline: true }, { isOnline: false, lastSeen: new Date() });
    await CallModel.updateMany(
      { status: { $in: ["ringing", "ongoing"] } },
      { $set: { status: "ended", endedAt: new Date() } }
    );
    console.log("[SERVER] ✅ Initialized: Stale online statuses reset to offline in MongoDB");
  } catch (error) {
    console.error("MongoDB connection error on startup:", error.message);
  }
});
