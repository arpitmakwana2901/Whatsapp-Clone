const express = require("express");
const rateLimit = require("express-rate-limit");
const auth = require("../middleware/auth");
const {
  getAiHistory,
  sendAiChat,
  regenerateAiReply,
  clearAiHistory,
} = require("../controllers/aiController");

const aiRoute = express.Router();

const aiPromptLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => (req.user?.userId ? `user:${req.user.userId}` : "anonymous"),
  message: {
    success: false,
    message: "Too many AI requests. Please wait a minute before sending more prompts.",
  },
});

// GET /ai/history - Fetch Gemini AI chat history for current user
aiRoute.get("/history", auth, getAiHistory);

// POST /ai/chat - Send a prompt to Gemini AI
aiRoute.post("/chat", auth, aiPromptLimiter, sendAiChat);

// POST /ai/regenerate - Regenerate the latest Gemini AI reply
aiRoute.post("/regenerate", auth, aiPromptLimiter, regenerateAiReply);

// DELETE /ai/history - Clear Gemini AI conversation history
aiRoute.delete("/history", auth, clearAiHistory);

module.exports = aiRoute;
