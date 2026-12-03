const UserModel = require("../model/userModel");
const { getConversationPreviewText } = require("../utils/messageFormatter");

const EXPO_PUSH_ENDPOINT = "https://exp.host/--/api/v2/push/send";
const EXPO_PUSH_CHUNK_SIZE = 100;

/**
 * Check whether a string matches Expo's push token format.
 */
const isValidExpoPushToken = (token) => {
  if (typeof token !== "string") return false;
  return /^(ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/.test(token.trim());
};

/**
 * Send push messages to Expo Push API in batches and prune unregistered tokens.
 */
const sendExpoPushMessages = async (messages, userIdForCleanup) => {
  if (!Array.isArray(messages) || messages.length === 0) return;

  const invalidTokens = [];

  for (let i = 0; i < messages.length; i += EXPO_PUSH_CHUNK_SIZE) {
    const chunk = messages.slice(i, i + EXPO_PUSH_CHUNK_SIZE);

    try {
      const response = await fetch(EXPO_PUSH_ENDPOINT, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Accept-Encoding": "gzip, deflate",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(chunk),
      });

      const result = await response.json();
      if (!response.ok || Array.isArray(result?.errors)) {
        console.error(
          `[PUSH] ❌ Expo push API error (HTTP ${response.status}):`,
          JSON.stringify(result?.errors || result)
        );
      }

      const tickets = Array.isArray(result?.data) ? result.data : [];

      tickets.forEach((ticket, idx) => {
        if (ticket?.status === "error") {
          console.error(
            `[PUSH] ❌ Expo push ticket error for ${chunk[idx]?.to || "unknown"}:`,
            ticket?.message || "Unknown error",
            ticket?.details ? JSON.stringify(ticket.details) : ""
          );
          if (ticket?.details?.error === "DeviceNotRegistered" && chunk[idx]?.to) {
            invalidTokens.push(chunk[idx].to);
          }
        }
      });
    } catch (error) {
      console.error("[PUSH] ❌ Failed to send Expo push batch:", error.message);
    }
  }

  if (invalidTokens.length > 0 && userIdForCleanup) {
    try {
      await UserModel.findByIdAndUpdate(userIdForCleanup, {
        $pull: { expoPushTokens: { $in: invalidTokens } },
      });
      console.log(
        `[PUSH] 🧹 Removed ${invalidTokens.length} unregistered push token(s) for user ${userIdForCleanup}`
      );
    } catch (cleanupError) {
      console.error("[PUSH] ❌ Failed to clean up invalid push tokens:", cleanupError.message);
    }
  }
};

/**
 * Send a push notification for a newly saved chat message when receiver is offline.
 */
const sendMessagePushNotification = async ({
  senderId,
  receiverId,
  messagePayload,
  savedMessage,
  sender: prefetchedSender,
}) => {
  try {
    if (!senderId || !receiverId || String(senderId) === String(receiverId)) {
      return;
    }

    const [receiver, sender] = await Promise.all([
      UserModel.findById(receiverId, "notificationsEnabled expoPushTokens").lean(),
      prefetchedSender
        ? Promise.resolve(prefetchedSender)
        : UserModel.findById(senderId, "fullName userId email avatarUrl about").lean(),
    ]);

    if (!receiver) {
      console.warn(`[PUSH] ⚠️ Skipped push: receiver ${receiverId} not found`);
      return;
    }

    if (receiver.notificationsEnabled === false) {
      console.log(`[PUSH] 🔕 Skipped push: notifications disabled for receiver ${receiverId}`);
      return;
    }

    const validTokens = (receiver.expoPushTokens || []).filter(isValidExpoPushToken);
    if (validTokens.length === 0) {
      console.log(`[PUSH] ⚠️ Skipped push: no registered Expo push tokens for receiver ${receiverId}`);
      return;
    }

    const senderName = sender?.fullName || "New Message";
    const previewBody =
      getConversationPreviewText(savedMessage || messagePayload) || "Sent you a message";

    const notifications = validTokens.map((pushToken) => ({
      to: pushToken,
      sound: "default",
      title: senderName,
      body: previewBody,
      channelId: "default",
      priority: "high",
      data: {
        type: "chat_message",
        messageId: messagePayload?.id || "",
        userId: String(senderId),
        userName: senderName,
        userEmail: sender?.email || "",
        userAvatar: sender?.avatarUrl || "",
        userAbout: sender?.about || "",
        userHandle: sender?.userId || "",
      },
    }));

    await sendExpoPushMessages(notifications, receiverId);
    console.log(
      `[PUSH] 🔔 Dispatched push notification to ${validTokens.length} device(s) for user ${receiverId}`
    );
  } catch (error) {
    console.error("[PUSH] ❌ Error preparing push notification:", error.message);
  }
};

module.exports = {
  isValidExpoPushToken,
  sendMessagePushNotification,
};
