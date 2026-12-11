const { GoogleGenAI } = require("@google/genai");

const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

let cachedClient = null;
let cachedApiKey = null;

/**
 * Returns the configured Gemini model name or the default fast model.
 */
const getActiveGeminiModel = () => {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
};

/**
 * Checks whether a Gemini API key is configured in the environment.
 */
const isGeminiConfigured = () => {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
};

/**
 * Lazily returns a GoogleGenAI client instance keyed to the current API key.
 */
const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const err = new Error(
      "GEMINI_API_KEY is not configured in backend/.env. Add your Google AI Studio key and restart the backend server."
    );
    err.status = 503;
    throw err;
  }

  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({ apiKey });
    cachedApiKey = apiKey;
  }

  return cachedClient;
};

/**
 * Converts recent database messages into Gemini Content[] format, ensuring
 * non-empty text parts and valid alternating roles.
 */
const buildGeminiContents = (historyMessages, currentPrompt) => {
  const contents = [];

  for (const msg of historyMessages) {
    const text = typeof msg?.text === "string" ? msg.text.trim() : "";
    if (!text || msg?.isError) continue;

    const role = msg.role === "model" ? "model" : "user";
    contents.push({
      role,
      parts: [{ text }],
    });
  }

  contents.push({
    role: "user",
    parts: [{ text: currentPrompt }],
  });

  return contents;
};

/**
 * Generates a response from Gemini using recent conversation context.
 */
const generateGeminiReply = async ({
  historyMessages = [],
  userPrompt,
  userName = "",
}) => {
  const client = getGeminiClient();
  const model = getActiveGeminiModel();
  const contents = buildGeminiContents(historyMessages, userPrompt);

  const systemInstruction = [
    "You are TAVRA AI, a smart, friendly, and concise assistant built inside the TAVRA mobile messaging app (powered by Google Gemini).",
    "Format answers cleanly for mobile reading: keep paragraphs short, use simple bullet points when listing steps, and avoid huge markdown tables.",
    "Reply in the same language the user writes in (English, Gujarati, Hindi, or Hinglish).",
    userName ? `The user's display name is ${userName}.` : "",
  ]
    .filter(Boolean)
    .join(" ");

  try {
    const response = await client.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction,
        temperature: 0.7,
        maxOutputTokens: 1536,
      },
    });

    const replyText = response?.text?.trim();
    if (!replyText) {
      const emptyErr = new Error("Gemini returned an empty response. Please try rephrasing your prompt.");
      emptyErr.status = 502;
      throw emptyErr;
    }

    return {
      text: replyText,
      model,
    };
  } catch (error) {
    const status = error?.status || error?.statusCode;
    let rawMsg = error?.message || "Gemini request failed.";

    // Unwrap JSON error strings returned by the SDK into a readable message
    if (typeof rawMsg === "string" && rawMsg.trim().startsWith("{")) {
      try {
        const parsed = JSON.parse(rawMsg);
        if (parsed?.error?.message) {
          rawMsg = parsed.error.message;
        }
      } catch {
        // Keep original message if not valid JSON
      }
    }

    if (status === 401 || status === 403 || rawMsg.toLowerCase().includes("api key")) {
      const authErr = new Error(
        "Invalid or unauthorized GEMINI_API_KEY. Verify your key in backend/.env."
      );
      authErr.status = 502;
      throw authErr;
    }

    if (status === 429 || rawMsg.toLowerCase().includes("quota") || rawMsg.toLowerCase().includes("rate")) {
      const rateErr = new Error(
        "Gemini rate limit or quota exceeded. Please wait a moment and try again."
      );
      rateErr.status = 429;
      throw rateErr;
    }

    if (error?.status && typeof rawMsg === "string" && rawMsg !== error.message) {
      const cleanErr = new Error(rawMsg);
      cleanErr.status = error.status;
      throw cleanErr;
    }

    if (error?.status) {
      throw error;
    }

    const wrapped = new Error(rawMsg);
    wrapped.status = 502;
    throw wrapped;
  }
};

module.exports = {
  getActiveGeminiModel,
  isGeminiConfigured,
  generateGeminiReply,
};
