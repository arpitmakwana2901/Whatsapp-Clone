const mongoose = require("mongoose");

const callSchema = new mongoose.Schema(
  {
    callerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    receiverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    callType: {
      type: String,
      enum: ["voice", "video"],
      required: true,
    },
    status: {
      type: String,
      enum: ["ringing", "ongoing", "ended", "missed", "rejected", "busy", "cancelled"],
      default: "ringing",
      index: true,
    },
    roomName: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    initiatedAt: {
      type: Date,
      default: Date.now,
    },
    answeredAt: {
      type: Date,
      default: null,
    },
    endedAt: {
      type: Date,
      default: null,
    },
    durationSec: {
      type: Number,
      default: 0,
      min: 0,
    },
    endedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

callSchema.index({ callerId: 1, initiatedAt: -1 });
callSchema.index({ receiverId: 1, initiatedAt: -1 });

const CallModel = mongoose.model("Call", callSchema);
module.exports = CallModel;
