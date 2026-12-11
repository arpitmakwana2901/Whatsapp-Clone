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
    const unreadQuery = {
      senderId: contactId,
      receiverId: currentUserId,
      deletedFor: { $ne: currentObjId },
      status: { $ne: "seen" },
    };
    const unreadDocs = await MessageModel.find(unreadQuery, "_id").lean();
    if (unreadDocs.length > 0) {
      const unreadIds = unreadDocs.map((doc) => doc._id.toString());
      const reader = await UserModel.findById(currentUserId, "showReadReceipts").lean();
      const showReadReceipts = reader?.showReadReceipts !== false;

      await MessageModel.updateMany(
        { _id: { $in: unreadDocs.map((d) => d._id) } },
        {
          $set: {
            status: "seen",
            readReceiptSuppressed: !showReadReceipts,
          },
        }
      );

      console.log(
        `[TICK] 👁️ getChatHistory marked ${unreadIds.length} message(s) as "seen" (reader=${currentUserId}, sender=${contactId}, showReadReceipts=${showReadReceipts})`
      );

      // Notify the sender in real-time via Socket.IO if io is available and read receipts are enabled
      const io = req.app?.get("io");
      if (io && showReadReceipts) {
        io.to(contactId).emit("messages_seen", {
          byUserId: currentUserId,
          senderId: contactId,
          receiverId: currentUserId,
          messageIds: unreadIds,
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
    const formattedMessages = messages.map((msg) =>
      formatMessagePayload(msg, { viewerUserId: currentUserId })
    );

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
          readReceiptSuppressed: 1,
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
          lastMessageId: { $first: "$_id" },
          lastText: { $first: "$text" },
          lastMessageType: { $first: "$messageType" },
          lastFileName: { $first: "$fileName" },
          lastIsDeletedForEveryone: { $first: "$isDeletedForEveryone" },
          lastMessageAt: { $first: "$createdAt" },
          lastMessageStatus: { $first: "$status" },
          lastReadReceiptSuppressed: { $first: "$readReceiptSuppressed" },
          lastMessageSenderId: { $first: "$senderId" },
        },
      },
    ]);

    // Format results
    const conversations = lastMsgAgg.map((item) => {
      const contactIdStr = item._id.toString();
      const unreadCount = unreadMap.get(contactIdStr) || 0;
      const isOutgoing = item.lastMessageSenderId.toString() === currentUserId.toString();
      const rawStatus = item.lastMessageStatus || "sent";
      const lastMessageStatus =
        isOutgoing && item.lastReadReceiptSuppressed && rawStatus === "seen"
          ? "delivered"
          : rawStatus;
      const lastMessage = getConversationPreviewText({
        text: item.lastText,
        messageType: item.lastMessageType,
        fileName: item.lastFileName,
        isDeletedForEveryone: item.lastIsDeletedForEveryone,
      });

      return {
        contactId: contactIdStr,
        lastMessageId: item.lastMessageId ? item.lastMessageId.toString() : undefined,
        unreadCount,
        lastMessage,
        lastMessageType: item.lastMessageType || "text",
        isDeletedForEveryone: Boolean(item.lastIsDeletedForEveryone),
        lastMessageAt: item.lastMessageAt ? new Date(item.lastMessageAt).toISOString() : null,
        lastMessageStatus,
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

/**
 * REST endpoint to mark all unread incoming messages across all chats as "seen".
 */
const markAllChatsRead = async (req, res) => {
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
    const unreadQuery = {
      receiverId: currentObjId,
      deletedFor: { $ne: currentObjId },
      status: { $ne: "seen" },
    };

    const unreadDocs = await MessageModel.find(
      unreadQuery,
      "_id senderId"
    ).lean();

    if (unreadDocs.length === 0) {
      return res.status(200).json({
        success: true,
        message: "All chats are already read",
        modifiedCount: 0,
      });
    }

    const reader = await UserModel.findById(
      currentUserId,
      "showReadReceipts"
    ).lean();
    const showReadReceipts = reader?.showReadReceipts !== false;

    const updateRes = await MessageModel.updateMany(
      { _id: { $in: unreadDocs.map((d) => d._id) } },
      {
        $set: {
          status: "seen",
          readReceiptSuppressed: !showReadReceipts,
        },
      }
    );

    const io = req.app?.get("io");
    if (io && showReadReceipts) {
      const bySender = new Map();
      for (const doc of unreadDocs) {
        const senderStr = doc.senderId.toString();
        if (!bySender.has(senderStr)) bySender.set(senderStr, []);
        bySender.get(senderStr).push(doc._id.toString());
      }
      for (const [senderIdStr, messageIds] of bySender.entries()) {
        io.to(senderIdStr).emit("messages_seen", {
          byUserId: currentUserId,
          senderId: senderIdStr,
          receiverId: currentUserId,
          messageIds,
          status: "seen",
        });
      }
    }

    console.log(
      `[MESSAGE API] [${timestamp}] ✅ Marked ${updateRes.modifiedCount} message(s) as read for user ${currentUserId}`
    );

    return res.status(200).json({
      success: true,
      message: "All chats marked as read",
      modifiedCount: updateRes.modifiedCount || 0,
    });
  } catch (error) {
    console.error(
      `[MESSAGE API] [${timestamp}] 🚨 Error marking all chats read:`,
      error.message
    );
    return res.status(500).json({
      success: false,
      message: "Server error while marking all chats as read",
      error: error.message,
    });
  }
};

/**
 * REST endpoint to delete selected (or all) conversations for the current user
 * by adding currentUserId to `deletedFor` on all matching messages.
 */
const deleteSelectedChats = async (req, res) => {
  const timestamp = new Date().toLocaleTimeString();
  try {
    const currentUserId = req.user?.userId;
    if (!currentUserId || !mongoose.Types.ObjectId.isValid(currentUserId)) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized: Invalid user session",
      });
    }

    const { contactIds, deleteAll } = req.body || {};
    const currentObjId = new mongoose.Types.ObjectId(currentUserId);

    let filter;
    if (deleteAll === true) {
      filter = {
        deletedFor: { $ne: currentObjId },
        $or: [{ senderId: currentObjId }, { receiverId: currentObjId }],
      };
    } else {
      if (!Array.isArray(contactIds) || contactIds.length === 0) {
        return res.status(400).json({
          success: false,
          message: "Please select at least one chat to delete",
        });
      }

      const validContactObjIds = contactIds
        .filter((id) => mongoose.Types.ObjectId.isValid(id))
        .map((id) => new mongoose.Types.ObjectId(id));

      if (validContactObjIds.length === 0) {
        return res.status(400).json({
          success: false,
          message: "No valid contact IDs provided",
        });
      }

      filter = {
        deletedFor: { $ne: currentObjId },
        $or: [
          { senderId: currentObjId, receiverId: { $in: validContactObjIds } },
          { senderId: { $in: validContactObjIds }, receiverId: currentObjId },
        ],
      };
    }

    const updateRes = await MessageModel.updateMany(filter, {
      $addToSet: { deletedFor: currentObjId },
    });

    console.log(
      `[MESSAGE API] [${timestamp}] 🗑️ Deleted ${updateRes.modifiedCount || 0} message(s) for user ${currentUserId}`
    );

    return res.status(200).json({
      success: true,
      message: "Selected chats deleted successfully",
      modifiedCount: updateRes.modifiedCount || 0,
    });
  } catch (error) {
    console.error(
      `[MESSAGE API] [${timestamp}] 🚨 Error deleting chats:`,
      error.message
    );
    return res.status(500).json({
      success: false,
      message: "Server error while deleting chats",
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
  markAllChatsRead,
  deleteSelectedChats,
};
