const mongoose = require("mongoose");
const MessageModel = require("../model/messageModel");
const UserModel = require("../model/userModel");
const {
  formatMessagePayload,
  getConversationPreviewText,
} = require("../utils/messageFormatter");
const {
  deleteMessageAction,
  reactMessageAction,
} = require("../services/messageActions");

/**
 * Controller to fetch chat history between the authenticated user and a selected contact.
 * - Extracts authenticated user ID from req.user.userId (verified JWT).
 * - Queries messages in both directions (sent by user to contact, or sent by contact to user).
 * - Sorts messages by createdAt in ascending order (oldest first).
 */
const getChatHistory = async (req, res) => {
  const timestamp = new Date().toLocaleTimeString();

  try {
    const currentUserId = req.user?.userId;
    const { contactId } = req.params;

    console.log(
      `[MESSAGE API] [${timestamp}] 💬 Fetching chat history: User (${currentUserId}) <-> Contact (${contactId})`
    );

    // 1. Validation: check presence of IDs
    if (!currentUserId) {
      console.warn(`[MESSAGE API] [${timestamp}] ⚠️ Access rejected: No authenticated user in request`);
      return res.status(401).json({
        success: false,
        message: "Unauthorized: Invalid user session",
      });
    }

    if (!contactId) {
      console.warn(`[MESSAGE API] [${timestamp}] ⚠️ Request rejected: Contact ID is missing`);
      return res.status(400).json({
        success: false,
        message: "Contact ID is required",
      });
    }

    // 2. Validation: check MongoDB ObjectId formats
    if (
      !mongoose.Types.ObjectId.isValid(currentUserId) ||
      !mongoose.Types.ObjectId.isValid(contactId)
    ) {
      console.warn(
        `[MESSAGE API] [${timestamp}] ⚠️ Request rejected: Invalid ObjectId format (currentUserId: ${currentUserId}, contactId: ${contactId})`
      );
      return res.status(400).json({
        success: false,
        message: "Invalid user ID or contact ID format",
      });
    }

    const currentObjId = new mongoose.Types.ObjectId(currentUserId);

    // 3. Automatically mark any unread messages from contactId to currentUserId as "seen"
    await MessageModel.updateMany(
      {
        senderId: contactId,
        receiverId: currentUserId,
        deletedFor: { $ne: currentObjId },
        status: { $ne: "seen" },
      },
      { $set: { status: "seen" } }
    );

    // Notify the sender in real-time via Socket.IO if io is available and read receipts are enabled
    const io = req.app?.get("io");
    if (io) {
      const reader = await UserModel.findById(currentUserId, "showReadReceipts").lean();
      if (reader?.showReadReceipts !== false) {
        io.to(contactId).emit("messages_seen", {
          byUserId: currentUserId,
          senderId: contactId,
          receiverId: currentUserId,
          status: "seen",
        });
      }
    }

    // 4. Query messages in both directions (excluding messages deleted for current user)
    const messages = await MessageModel.find({
      deletedFor: { $ne: currentObjId },
      $or: [
        { senderId: currentUserId, receiverId: contactId },
        { senderId: contactId, receiverId: currentUserId },
      ],
    })
      .sort({ createdAt: 1 }) // Ascending order (oldest first)
      .lean();

    console.log(
      `[MESSAGE API] [${timestamp}] ✅ Found ${messages.length} messages between ${currentUserId} and ${contactId}`
    );

    // 5. Format response data consistently including rich media, reply, reactions, and delete flags
    const formattedMessages = messages.map((msg) => formatMessagePayload(msg));

    return res.status(200).json({
      success: true,
      message: "Chat history fetched successfully",
      count: formattedMessages.length,
      data: formattedMessages,
    });
  } catch (error) {
    console.error(`[MESSAGE API] [${timestamp}] 🚨 Error fetching chat history:`, error.message);
    return res.status(500).json({
      success: false,
      message: "Server error while fetching chat history",
      error: error.message,
    });
  }
};

/**
 * Controller to fetch conversations summary for the authenticated user:
 * - Unread message counts per contact (where receiver is current user and status != "seen")
 * - Last message text, timestamp, and status for each conversation
 */
const getConversationsSummary = async (req, res) => {
  const timestamp = new Date().toLocaleTimeString();
  try {
    const currentUserId = req.user?.userId;
    if (!currentUserId || !mongoose.Types.ObjectId.isValid(currentUserId)) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized: Invalid user session",
      });
    }

    const currentObjId = new mongoose.Types.ObjectId(currentUserId);

    // 1. Aggregate unread message count per sender (excluding deleted-for-me messages)
    const unreadAgg = await MessageModel.aggregate([
      {
        $match: {
          receiverId: currentObjId,
          deletedFor: { $ne: currentObjId },
          status: { $ne: "seen" },
        },
      },
      {
        $group: {
          _id: "$senderId",
          unreadCount: { $sum: 1 },
        },
      },
    ]);

    const unreadMap = new Map();
    for (const item of unreadAgg) {
      unreadMap.set(item._id.toString(), item.unreadCount);
    }

    // 2. Aggregate last message per conversation (excluding deleted-for-me messages)
    const lastMsgAgg = await MessageModel.aggregate([
      {
        $match: {
          deletedFor: { $ne: currentObjId },
          $or: [{ senderId: currentObjId }, { receiverId: currentObjId }],
        },
      },
      {
        $sort: { createdAt: -1 },
      },
      {
        $project: {
          text: 1,
          messageType: 1,
          fileName: 1,
          isDeletedForEveryone: 1,
          senderId: 1,
          receiverId: 1,
          status: 1,
          createdAt: 1,
          contactId: {
            $cond: {
              if: { $eq: ["$senderId", currentObjId] },
              then: "$receiverId",
              else: "$senderId",
            },
          },
        },
      },
      {
        $group: {
          _id: "$contactId",
          lastText: { $first: "$text" },
          lastMessageType: { $first: "$messageType" },
          lastFileName: { $first: "$fileName" },
          lastIsDeletedForEveryone: { $first: "$isDeletedForEveryone" },
          lastMessageAt: { $first: "$createdAt" },
          lastMessageStatus: { $first: "$status" },
          lastMessageSenderId: { $first: "$senderId" },
        },
      },
    ]);

    // Format results
    const conversations = lastMsgAgg.map((item) => {
      const contactIdStr = item._id.toString();
      const unreadCount = unreadMap.get(contactIdStr) || 0;
      const isOutgoing = item.lastMessageSenderId.toString() === currentUserId.toString();
      const lastMessage = getConversationPreviewText({
        text: item.lastText,
        messageType: item.lastMessageType,
        fileName: item.lastFileName,
        isDeletedForEveryone: item.lastIsDeletedForEveryone,
      });

      return {
        contactId: contactIdStr,
        unreadCount,
        lastMessage,
        lastMessageType: item.lastMessageType || "text",
        isDeletedForEveryone: Boolean(item.lastIsDeletedForEveryone),
        lastMessageAt: item.lastMessageAt ? new Date(item.lastMessageAt).toISOString() : null,
        lastMessageStatus: item.lastMessageStatus || "sent",
        isOutgoing,
      };
    });

    console.log(
      `[MESSAGE API] [${timestamp}] 📊 Retrieved summary for ${conversations.length} active conversations for user ${currentUserId}`
    );

    return res.status(200).json({
      success: true,
      data: conversations,
    });
  } catch (error) {
    console.error(`[MESSAGE API] [${timestamp}] 🚨 Error fetching conversations summary:`, error.message);
    return res.status(500).json({
      success: false,
      message: "Server error while fetching conversations summary",
      error: error.message,
    });
  }
};

/**
 * Controller to upload a media attachment (image, document/file, or voice note audio).
 */
const uploadMedia = async (req, res) => {
  const timestamp = new Date().toLocaleTimeString();
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "No file uploaded",
      });
    }

    const mediaUrl = `/uploads/${req.file.filename}`;
    console.log(
      `[MESSAGE API] [${timestamp}] 📎 Uploaded media file: ${req.file.originalname} -> ${mediaUrl} (${req.file.size} bytes)`
    );

    return res.status(200).json({
      success: true,
      message: "File uploaded successfully",
      data: {
        mediaUrl,
        fileName: req.file.originalname,
        fileSize: req.file.size,
        mimeType: req.file.mimetype,
      },
    });
  } catch (error) {
    console.error(`[MESSAGE API] [${timestamp}] 🚨 Error uploading media:`, error.message);
    return res.status(500).json({
      success: false,
      message: "Server error while uploading media",
      error: error.message,
    });
  }
};

/**
 * REST endpoint to delete a message ("for_me" or "for_everyone").
 */
const deleteMessage = async (req, res) => {
  try {
    const currentUserId = req.user?.userId;
    const { messageId } = req.params;
    const deleteType = req.body?.deleteType || req.query?.deleteType || "for_me";
    const io = req.app?.get("io");

    const result = await deleteMessageAction({
      messageId,
      userId: currentUserId,
      deleteType,
      io,
    });

    return res.status(result.status).json({
      success: result.success,
      message: result.message || "Message deleted",
      data: result.data,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Server error while deleting message",
      error: error.message,
    });
  }
};

/**
 * REST endpoint to toggle an emoji reaction on a message.
 */
const reactToMessage = async (req, res) => {
  try {
    const currentUserId = req.user?.userId;
    const { messageId } = req.params;
    const { emoji } = req.body || {};
    const io = req.app?.get("io");

    const result = await reactMessageAction({
      messageId,
      userId: currentUserId,
      emoji,
      io,
    });

    return res.status(result.status).json({
      success: result.success,
      message: result.message || "Reaction updated",
      data: result.data,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Server error while updating reaction",
      error: error.message,
    });
  }
};

module.exports = {
  getChatHistory,
  getConversationsSummary,
  uploadMedia,
  deleteMessage,
  reactToMessage,
};
