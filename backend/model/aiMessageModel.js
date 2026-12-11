const mongoose = require("mongoose");

const aiMessageSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: ["user", "model"],
      required: true,
    },
    text: {
      type: String,
      required: true,
      trim: true,
    },
    model: {
      type: String,
      default: "gemini-3.5-flash-lite",
    },
    isError: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

aiMessageSchema.index({ userId: 1, createdAt: 1 });

const AiMessageModel = mongoose.model("aiMessage", aiMessageSchema);

module.exports = AiMessageModel;
