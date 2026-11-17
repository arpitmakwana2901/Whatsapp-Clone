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
const userRoute = require("./routes/userRoute");
const productRouter = require("./routes/productRoute");
const MessageModel = require("./model/messageModel");

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 3690;

// Socket.IO server with CORS enabled
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
});

// Middlewares
app.use(cors());
app.use(express.json());

// Health check endpoints
app.get("/", (req, res) => {
  res.status(200).json({
    message: "WhatsAppClone Backend API is running",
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
app.use("/user", userRoute);
app.use("/product", productRouter);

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

  // Each user joins their own private room using their actual user ID
  socket.join(userId);
  console.log(`[SOCKET] 🔒 User "${userId}" joined private room "${userId}"`);

  // Handle incoming private message with MongoDB persistence
  socket.on("send_message", async (messageData) => {
    console.log(`[SOCKET] 📨 Incoming message from ${userId}:`, messageData);

    const text = messageData?.text ? String(messageData.text).trim() : "";
    const receiverId = messageData?.receiverId || messageData?.recipientId;

    // 1. Validate required fields
    if (!text) {
      console.warn(`[SOCKET] ⚠️ Message rejected from ${userId}: text is empty`);
      socket.emit("message_error", { message: "Message text cannot be empty" });
      return;
    }

    if (!receiverId) {
      console.warn(`[SOCKET] ⚠️ Message rejected from ${userId}: Missing receiverId`);
      socket.emit("message_error", { message: "receiverId is required" });
      return;
    }

    // Validate ID format
    if (!mongoose.Types.ObjectId.isValid(socket.userId) || !mongoose.Types.ObjectId.isValid(receiverId)) {
      console.warn(`[SOCKET] ⚠️ Message rejected: Invalid ObjectId format (sender: ${socket.userId}, receiver: ${receiverId})`);
      socket.emit("message_error", { message: "Invalid user ID format" });
      return;
    }

    try {
      // 2. Save message to MongoDB using verified senderId from JWT (socket.userId)
      const newMessage = new MessageModel({
        senderId: socket.userId,
        receiverId: receiverId,
        text: text,
        createdAt: messageData?.createdAt ? new Date(messageData.createdAt) : new Date(),
      });

      const savedMessage = await newMessage.save();
      console.log(`[SOCKET DB] 💾 Message saved to MongoDB (ID: ${savedMessage._id})`);

      // 3. Prepare payload for real-time delivery
      const messagePayload = {
        _id: savedMessage._id.toString(),
        id: savedMessage._id.toString(),
        text: savedMessage.text,
        senderId: savedMessage.senderId.toString(),
        receiverId: savedMessage.receiverId.toString(),
        recipientId: savedMessage.receiverId.toString(),
        createdAt: savedMessage.createdAt.toISOString(),
      };

      // 4. Deliver ONLY to receiver's private room after successful save (no broadcast)
      io.to(messagePayload.receiverId).emit("receive_message", messagePayload);

      // Log delivery status
      const receiverRoom = io.sockets.adapter.rooms.get(messagePayload.receiverId);
      const activeCount = receiverRoom ? receiverRoom.size : 0;
      if (activeCount > 0) {
        console.log(`[SOCKET] ✉️ Delivered to room "${messagePayload.receiverId}" (${activeCount} active socket(s))`);
      } else {
        console.log(`[SOCKET] ℹ️ Receiver "${messagePayload.receiverId}" is offline; message saved safely in MongoDB`);
      }
    } catch (dbError) {
      // 5. Handle database errors properly: do NOT deliver message if MongoDB saving fails
      console.error(`[SOCKET DB] ❌ Failed to save message to MongoDB:`, dbError.message);
      socket.emit("message_error", {
        message: "Failed to save message to database",
        error: dbError.message,
      });
    }
  });

  socket.on("disconnect", (reason) => {
    console.log(`[SOCKET] 🚪 Disconnected: ${userName} (${userId}) [Reason: ${reason}]`);
  });
});

// Start Server and connect to Database
server.listen(PORT, async () => {
  console.log(`Server is running on port ${PORT}`);

  try {
    await connection();
  } catch (error) {
    console.error("MongoDB connection error on startup:", error.message);
  }
});
