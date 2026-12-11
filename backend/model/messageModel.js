const mongoose = require("mongoose");

const reactionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
    },
    emoji: {
      type: String,
      required: true,
    },
  },
  { _id: false }
);

const replyToSchema = new mongoose.Schema(
  {
    messageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "message",
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
    },
    senderName: {
      type: String,
      default: "",
    },
    text: {
      type: String,
      default: "",
    },
    messageType: {
      type: String,
      enum: ["text", "image", "file", "audio"],
      default: "text",
    },
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema({
  senderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
    required: true,
  },
  receiverId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
    required: true,
  },
  text: {
    type: String,
    default: "",
    trim: true,
  },
  messageType: {
    type: String,
    enum: ["text", "image", "file", "audio"],
    default: "text",
  },
  mediaUrl: {
    type: String,
    default: null,
  },
  fileName: {
    type: String,
    default: null,
  },
  fileSize: {
    type: Number,
    default: null,
  },
  mimeType: {
    type: String,
    default: null,
  },
  audioDuration: {
    type: Number,
    default: null,
  },
  waveform: {
    type: [Number],
    default: undefined,
  },
  replyTo: {
    type: replyToSchema,
    default: null,
  },
  isForwarded: {
    type: Boolean,
    default: false,
  },
  reactions: {
    type: [reactionSchema],
    default: [],
  },
  isDeletedForEveryone: {
    type: Boolean,
    default: false,
  },
  deletedFor: {
    type: [{ type: mongoose.Schema.Types.ObjectId, ref: "user" }],
    default: [],
  },
  status: {
    type: String,
    enum: ["sent", "delivered", "seen"],
    default: "sent",
    index: true,
  },
  readReceiptSuppressed: {
    type: Boolean,
    default: false,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const MessageModel = mongoose.model("message", messageSchema);

module.exports = MessageModel;
