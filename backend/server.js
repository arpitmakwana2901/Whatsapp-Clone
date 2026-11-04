
const express = require("express");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");
require("dotenv").config();

const connection = require("./config/db");
const userRoute = require("./routes/userRoute");
const productRouter = require("./routes/productRoute");

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 3690;

// Socket.IO server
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

// Existing Routes
app.use("/user", userRoute);
app.use("/product", productRouter);

// Socket.IO connection event

io.on("connection", (socket) => {
  console.log("A client connected:", socket.id);

  // Receive a message from a client
  socket.on("send_message", (messageData) => {
    console.log("Message received:", messageData);

    // Send the message to all connected clients
    io.emit("receive_message", messageData);
  });

  socket.on("disconnect", () => {
    console.log("A client disconnected:", socket.id);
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
