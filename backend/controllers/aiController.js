const mongoose = require("mongoose");
const AiMessageModel = require("../model/aiMessageModel");
const UserModel = require("../model/userModel");
const {
  generateGeminiReply,
  getActiveGeminiModel,
  isGeminiConfigured,
} = require("../services/geminiService");

const CONTEXT_HISTORY_LIMIT = 16;
const MAX_PROMPT_LENGTH = 4000;

const formatAiMessage = (doc) => ({
  _id: String(doc._id),
  role: doc.role,
  text: doc.text,
  model: doc.model || getActiveGeminiModel(),
  isError: Boolean(doc.isError),
  createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
});

/**
 * GET /ai/history - Fetch persisted Gemini AI messages for the logged-in user.
 */
const getAiHistory = async (req, res) => {
  try {
    const userId = req.user?.userId;
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized: Invalid user session",
      });
    }

    const messages = await AiMessageModel.find({ userId })
      .sort({ createdAt: 1 })
      .limit(100)
      .lean();

    return res.status(200).json({
      success: true,
      configured: isGeminiConfigured(),
      model: getActiveGeminiModel(),
      data: messages.map(formatAiMessage),
    });
  } catch (error) {
    console.error("[AI API] Error fetching AI history:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to load Gemini AI chat history.",
    });
  }
};

/**
 * POST /ai/chat - Send a prompt to Gemini AI and persist both turns.
 */
const sendAiChat = async (req, res) => {
  try {
    const userId = req.user?.userId;
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized: Invalid user session",
      });
    }

    const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
    if (!prompt) {
      return res.status(400).json({
        success: false,
        message: "Please enter a message before sending.",
      });
    }

    if (prompt.length > MAX_PROMPT_LENGTH) {
      return res.status(400).json({
        success: false,
        message: `Message is too long (max ${MAX_PROMPT_LENGTH} characters).`,
      });
    }

    if (!isGeminiConfigured()) {
      return res.status(503).json({
        success: false,
        message:
          "Gemini API key is not configured yet. Add GEMINI_API_KEY in backend/.env and restart the server.",
      });
    }

    const [recentHistory, userDoc] = await Promise.all([
      AiMessageModel.find({ userId, isError: { $ne: true } })
        .sort({ createdAt: -1 })
        .limit(CONTEXT_HISTORY_LIMIT)
        .lean(),
      UserModel.findById(userId, "fullName").lean(),
    ]);

    const chronologicalHistory = recentHistory.reverse();

    const { text: replyText, model } = await generateGeminiReply({
      historyMessages: chronologicalHistory,
      userPrompt: prompt,
      userName: userDoc?.fullName || "",
    });

    const userMessageDoc = await AiMessageModel.create({
      userId,
      role: "user",
      text: prompt,
      model,
    });

    const assistantMessageDoc = await AiMessageModel.create({
      userId,
      role: "model",
      text: replyText,
      model,
    });

    return res.status(200).json({
      success: true,
      data: {
        userMessage: formatAiMessage(userMessageDoc),
        assistantMessage: formatAiMessage(assistantMessageDoc),
      },
    });
  } catch (error) {
    console.error("[AI API] Error generating Gemini response:", error.message);
    const statusCode = error?.status || 500;
    return res.status(statusCode).json({
      success: false,
      message: error?.message || "Failed to generate Gemini response.",
    });
  }
};

/**
 * POST /ai/regenerate - Regenerate the latest assistant reply using existing context.
 */
const regenerateAiReply = async (req, res) => {
  try {
    const userId = req.user?.userId;
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized: Invalid user session",
      });
    }

    if (!isGeminiConfigured()) {
      return res.status(503).json({
        success: false,
        message:
          "Gemini API key is not configured yet. Add GEMINI_API_KEY in backend/.env and restart the server.",
      });
    }

    const lastUserMessage = await AiMessageModel.findOne({
      userId,
      role: "user",
    })
      .sort({ createdAt: -1 })
      .lean();

    if (!lastUserMessage) {
      return res.status(400).json({
        success: false,
        message: "No previous user prompt found to regenerate.",
      });
    }

    // Remove model responses created after the last user prompt before regenerating
    await AiMessageModel.deleteMany({
      userId,
      role: "model",
      createdAt: { $gte: lastUserMessage.createdAt },
    });

    const [priorHistory, userDoc] = await Promise.all([
      AiMessageModel.find({
        userId,
        isError: { $ne: true },
        createdAt: { $lt: lastUserMessage.createdAt },
      })
        .sort({ createdAt: -1 })
        .limit(CONTEXT_HISTORY_LIMIT)
        .lean(),
      UserModel.findById(userId, "fullName").lean(),
    ]);

    const { text: replyText, model } = await generateGeminiReply({
      historyMessages: priorHistory.reverse(),
      userPrompt: lastUserMessage.text,
      userName: userDoc?.fullName || "",
    });

    const assistantMessageDoc = await AiMessageModel.create({
      userId,
      role: "model",
      text: replyText,
      model,
    });

    return res.status(200).json({
      success: true,
      data: {
        userMessage: formatAiMessage(lastUserMessage),
        assistantMessage: formatAiMessage(assistantMessageDoc),
      },
    });
  } catch (error) {
    console.error("[AI API] Error regenerating Gemini response:", error.message);
    const statusCode = error?.status || 500;
    return res.status(statusCode).json({
      success: false,
      message: error?.message || "Failed to regenerate Gemini response.",
    });
  }
};

/**
 * DELETE /ai/history - Clear all Gemini AI messages for the logged-in user.
 */
const clearAiHistory = async (req, res) => {
  try {
    const userId = req.user?.userId;
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized: Invalid user session",
      });
    }

    const result = await AiMessageModel.deleteMany({ userId });

    return res.status(200).json({
      success: true,
      message: "AI chat history cleared",
      deletedCount: result.deletedCount || 0,
    });
  } catch (error) {
    console.error("[AI API] Error clearing AI history:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to clear AI chat history.",
    });
  }
};

module.exports = {
  getAiHistory,
  sendAiChat,
  regenerateAiReply,
  clearAiHistory,
};
