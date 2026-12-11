/**
 * Shared formatting helpers for rich chat messages across Socket.IO and REST controllers.
 */

const formatReplyTo = (replyTo) => {
  if (!replyTo || !replyTo.messageId) return null;
  return {
    messageId: replyTo.messageId.toString(),
    senderId: replyTo.senderId ? replyTo.senderId.toString() : "",
    senderName: replyTo.senderName || "",
    text: replyTo.text || "",
    messageType: replyTo.messageType || "text",
  };
};

const formatReactions = (reactions) => {
  if (!Array.isArray(reactions)) return [];
  return reactions
    .filter((r) => r && r.userId && r.emoji)
    .map((r) => ({
      userId: r.userId.toString(),
      emoji: r.emoji,
    }));
};

const formatMessagePayload = (msg, extra = {}) => {
  const isDeleted = Boolean(msg.isDeletedForEveryone);
  const idStr = msg._id ? msg._id.toString() : msg.id || "";
  const senderStr = msg.senderId ? msg.senderId.toString() : "";
  const receiverStr = msg.receiverId ? msg.receiverId.toString() : "";
  const viewerStr = extra.viewerUserId ? String(extra.viewerUserId) : "";
  const rawStatus = msg.status || "sent";
  const resolvedStatus =
    msg.readReceiptSuppressed && viewerStr && viewerStr === senderStr && rawStatus === "seen"
      ? "delivered"
      : rawStatus;

  const payload = {
    _id: idStr,
    id: idStr,
    text: isDeleted ? "" : msg.text || "",
    messageType: isDeleted ? "text" : msg.messageType || "text",
    mediaUrl: isDeleted ? null : msg.mediaUrl || null,
    fileName: isDeleted ? null : msg.fileName || null,
    fileSize: isDeleted ? null : msg.fileSize ?? null,
    mimeType: isDeleted ? null : msg.mimeType || null,
    audioDuration: isDeleted ? null : msg.audioDuration ?? null,
    waveform: isDeleted ? undefined : Array.isArray(msg.waveform) ? msg.waveform : undefined,
    replyTo: isDeleted ? null : formatReplyTo(msg.replyTo),
    isForwarded: isDeleted ? false : Boolean(msg.isForwarded),
    reactions: isDeleted ? [] : formatReactions(msg.reactions),
    isDeletedForEveryone: isDeleted,
    senderId: senderStr,
    receiverId: receiverStr,
    recipientId: receiverStr,
    status: resolvedStatus,
    createdAt: msg.createdAt
      ? new Date(msg.createdAt).toISOString()
      : new Date().toISOString(),
  };

  if (extra.clientTempId) {
    payload.clientTempId = extra.clientTempId;
  }

  return payload;
};

const getConversationPreviewText = (msg) => {
  if (!msg) return "";
  if (msg.isDeletedForEveryone) return "🚫 This message was deleted";

  const type = msg.messageType || "text";
  const text = msg.text ? String(msg.text).trim() : "";

  if (type === "image") {
    return text ? `📷 ${text}` : "📷 Photo";
  }
  if (type === "audio") {
    return "🎤 Voice message";
  }
  if (type === "file") {
    return msg.fileName ? `📄 ${msg.fileName}` : "📄 Document";
  }
  return text;
};

module.exports = {
  formatMessagePayload,
  formatReactions,
  formatReplyTo,
  getConversationPreviewText,
};
