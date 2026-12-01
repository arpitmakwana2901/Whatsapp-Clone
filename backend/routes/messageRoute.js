const express = require("express");
const auth = require("../middleware/auth");
const upload = require("../utils/uploadMiddleware");
const {
  getChatHistory,
  getConversationsSummary,
  uploadMedia,
  deleteMessage,
  reactToMessage,
} = require("../controllers/messageController");

const messageRoute = express.Router();

// GET /messages/conversations - Fetch list of active conversations with unread counts and last message (Protected with JWT auth)
messageRoute.get("/conversations", auth, getConversationsSummary);

// POST /messages/upload - Upload image, file, or voice note audio (Protected with JWT auth)
messageRoute.post("/upload", auth, upload.single("file"), uploadMedia);

// DELETE /messages/:messageId - Delete message for me or for everyone (Protected with JWT auth)
messageRoute.delete("/:messageId", auth, deleteMessage);

// POST /messages/:messageId/react - Add/toggle emoji reaction on a message (Protected with JWT auth)
messageRoute.post("/:messageId/react", auth, reactToMessage);

// GET /messages/:contactId - Fetch conversation history with a specific contact (Protected with JWT auth)
messageRoute.get("/:contactId", auth, getChatHistory);

module.exports = messageRoute;
