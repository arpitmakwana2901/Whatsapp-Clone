const mongoose = require("mongoose");
const MessageModel = require("../model/messageModel");
const { formatReactions } = require("../utils/messageFormatter");

/**
 * Shared business logic for deleting a message ("for_me" or "for_everyone")
 * and broadcasting the update over Socket.IO.
 */
const deleteMessageAction = async ({ messageId, userId, deleteType, io }) => {
  if (!messageId || !mongoose.Types.ObjectId.isValid(messageId)) {
    return { success: false, status: 400, message: "Invalid message ID" };
  }
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    return { success: false, status: 401, message: "Unauthorized user" };
  }
  if (deleteType !== "for_me" && deleteType !== "for_everyone") {
    return { success: false, status: 400, message: "Invalid deleteType" };
  }

  const msg = await MessageModel.findById(messageId);
  if (!msg) {
    return { success: false, status: 404, message: "Message not found" };
  }

  const userStr = userId.toString();
  const senderStr = msg.senderId.toString();
  const receiverStr = msg.receiverId.toString();

  if (userStr !== senderStr && userStr !== receiverStr) {
    return { success: false, status: 403, message: "Not authorized to delete this message" };
  }

  if (deleteType === "for_everyone") {
    if (userStr !== senderStr) {
      return {
        success: false,
        status: 403,
        message: "Only the sender can delete a message for everyone",
      };
    }

    msg.isDeletedForEveryone = true;
    msg.text = "";
    msg.mediaUrl = null;
    msg.fileName = null;
    msg.fileSize = null;
    msg.mimeType = null;
    msg.audioDuration = null;
    msg.waveform = undefined;
    msg.replyTo = null;
    msg.reactions = [];
    await msg.save();

    const payload = {
      messageId: msg._id.toString(),
      deleteType: "for_everyone",
      senderId: senderStr,
      receiverId: receiverStr,
    };

    if (io) {
      io.to(senderStr).emit("message_deleted", payload);
      if (receiverStr !== senderStr) {
        io.to(receiverStr).emit("message_deleted", payload);
      }
    }

    return { success: true, status: 200, data: payload };
  }

  // deleteType === "for_me"
  await MessageModel.updateOne(
    { _id: msg._id },
    { $addToSet: { deletedFor: new mongoose.Types.ObjectId(userStr) } }
  );

  const payload = {
    messageId: msg._id.toString(),
    deleteType: "for_me",
    userId: userStr,
    senderId: senderStr,
    receiverId: receiverStr,
  };

  if (io) {
    io.to(userStr).emit("message_deleted", payload);
  }

  return { success: true, status: 200, data: payload };
};

/**
 * Shared business logic for toggling/updating an emoji reaction on a message
 * and broadcasting the updated reactions list over Socket.IO.
 */
const reactMessageAction = async ({ messageId, userId, emoji, io }) => {
  if (!messageId || !mongoose.Types.ObjectId.isValid(messageId)) {
    return { success: false, status: 400, message: "Invalid message ID" };
  }
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    return { success: false, status: 401, message: "Unauthorized user" };
  }

  const cleanEmoji = typeof emoji === "string" ? emoji.trim() : "";
  if (!cleanEmoji || cleanEmoji.length > 16) {
    return { success: false, status: 400, message: "Invalid emoji reaction" };
  }

  const msg = await MessageModel.findById(messageId);
  if (!msg) {
    return { success: false, status: 404, message: "Message not found" };
  }

  const userStr = userId.toString();
  const senderStr = msg.senderId.toString();
  const receiverStr = msg.receiverId.toString();

  if (userStr !== senderStr && userStr !== receiverStr) {
    return { success: false, status: 403, message: "Not authorized to react to this message" };
  }

  if (msg.isDeletedForEveryone) {
    return { success: false, status: 400, message: "Cannot react to a deleted message" };
  }

  if (!Array.isArray(msg.reactions)) {
    msg.reactions = [];
  }

  const existingIndex = msg.reactions.findIndex(
    (r) => r.userId && r.userId.toString() === userStr
  );

  if (existingIndex !== -1) {
    if (msg.reactions[existingIndex].emoji === cleanEmoji) {
      msg.reactions.splice(existingIndex, 1);
    } else {
      msg.reactions[existingIndex].emoji = cleanEmoji;
    }
  } else {
    msg.reactions.push({
      userId: new mongoose.Types.ObjectId(userStr),
      emoji: cleanEmoji,
    });
  }

  await msg.save();

  const reactions = formatReactions(msg.reactions);
  const payload = {
    messageId: msg._id.toString(),
    reactions,
    senderId: senderStr,
    receiverId: receiverStr,
  };

  if (io) {
    io.to(senderStr).emit("message_reaction_updated", payload);
    if (receiverStr !== senderStr) {
      io.to(receiverStr).emit("message_reaction_updated", payload);
    }
  }

  return { success: true, status: 200, data: payload };
};

module.exports = {
  deleteMessageAction,
  reactMessageAction,
};
