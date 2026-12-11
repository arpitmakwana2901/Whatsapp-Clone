const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
    },
    userId: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    email: {
      type: String,
      required: false,
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    mobileNumber: {
      type: String,
      required: true,
      unique: true,
      sparse: true,
      trim: true,
      index: true,
    },
    password: {
      type: String,
      required: false,
    },
    authMethod: {
      type: String,
      enum: ["email", "mobile"],
      default: "email",
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    isMobileVerified: {
      type: Boolean,
      default: false,
    },
    isOnline: {
      type: Boolean,
      default: false,
    },
    lastSeen: {
      type: Date,
      default: Date.now,
    },
    avatarUrl: {
      type: String,
      default: null,
    },
    about: {
      type: String,
      default: "Hey there! I am using TAVRA.",
      trim: true,
      maxlength: 200,
    },
    showLastSeen: {
      type: Boolean,
      default: true,
    },
    showReadReceipts: {
      type: Boolean,
      default: true,
    },
    notificationsEnabled: {
      type: Boolean,
      default: true,
    },
    expoPushTokens: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Virtual field "name" for backward compatibility with existing chat and user lists
userSchema.virtual("name").get(function () {
  return this.fullName;
});

const UserModel = mongoose.model("User", userSchema);
module.exports = UserModel;
