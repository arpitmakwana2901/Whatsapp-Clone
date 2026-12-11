const mongoose = require("mongoose");

const STATUS_TTL_MS = 24 * 60 * 60 * 1000;

const statusViewerSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    viewedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const statusSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ["text", "image"],
      required: true,
    },
    text: {
      type: String,
      trim: true,
      maxlength: 700,
      default: "",
    },
    mediaUrl: {
      type: String,
      trim: true,
      default: null,
    },
    backgroundColors: {
      type: [String],
      default: ["#6C5CE7", "#00D4AA"],
    },
    viewers: {
      type: [statusViewerSchema],
      default: [],
    },
    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + STATUS_TTL_MS),
    },
  },
  {
    timestamps: true,
  }
);

// Automatically expire status documents 24 hours after creation
statusSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
statusSchema.index({ userId: 1, expiresAt: -1, createdAt: 1 });

const StatusModel = mongoose.model("Status", statusSchema);

module.exports = StatusModel;
module.exports.STATUS_TTL_MS = STATUS_TTL_MS;
