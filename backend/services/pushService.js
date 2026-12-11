const UserModel = require("../model/userModel");
const { getConversationPreviewText } = require("../utils/messageFormatter");

const EXPO_PUSH_ENDPOINT = "https://exp.host/--/api/v2/push/send";
const EXPO_PUSH_RECEIPTS_ENDPOINT = "https://exp.host/--/api/v2/push/getReceipts";
const EXPO_PUSH_CHUNK_SIZE = 100;
const EXPO_RECEIPT_CHECK_DELAY_MS = 5000;
const MAX_PUSH_AVATAR_URL_LENGTH = 512;

/**
 * Strip base64 data URIs or oversized URLs so FCM/APNs 4 KB payload limit is never exceeded.
 */
const sanitizeAvatarForPush = (avatarUrl) => {
  if (typeof avatarUrl !== "string") return "";
  const trimmed = avatarUrl.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("data:") || trimmed.length > MAX_PUSH_AVATAR_URL_LENGTH) {
    return "";
  }
  return trimmed;
};

/**
 * Query Expo Push Receipts after dispatch to verify FCM/APNs delivery and prune dead tokens.
 */
const checkExpoPushReceiptsLater = (ticketEntries, userIdForCleanup) => {
  if (!Array.isArray(ticketEntries) || ticketEntries.length === 0) return;

  const timer = setTimeout(async () => {
    const ticketIds = ticketEntries.map((entry) => entry.id);
    const invalidTokens = [];

    try {
      const response = await fetch(EXPO_PUSH_RECEIPTS_ENDPOINT, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Accept-Encoding": "gzip, deflate",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ids: ticketIds }),
      });

      const result = await response.json();
      const receipts = result?.data && typeof result.data === "object" ? result.data : {};

      for (const entry of ticketEntries) {
        const receipt = receipts[entry.id];
        if (!receipt) {
          console.log(
            `[PUSH RECEIPT] ⏳ Receipt pending/missing for ticket=${entry.id}, token=${entry.token.slice(0, 28)}...`
          );
          continue;
        }

        if (receipt.status === "ok") {
          console.log(
            `[PUSH RECEIPT] ✅ Delivered by FCM/APNs (ticket=${entry.id}, user=${userIdForCleanup || "n/a"}, token=${entry.token.slice(0, 28)}...)`
          );
        } else {
          console.error(
            `[PUSH RECEIPT] ❌ Delivery error (ticket=${entry.id}, user=${userIdForCleanup || "n/a"}, token=${entry.token.slice(0, 28)}...): ${receipt.message || "Unknown"}`,
            receipt.details ? JSON.stringify(receipt.details) : ""
          );
          if (receipt?.details?.error === "DeviceNotRegistered") {
            invalidTokens.push(entry.token);
          }
        }
      }
    } catch (error) {
      console.error("[PUSH RECEIPT] ❌ Failed to fetch Expo push receipts:", error.message);
    }

    if (invalidTokens.length > 0 && userIdForCleanup) {
      try {
        await UserModel.findByIdAndUpdate(userIdForCleanup, {
          $pull: { expoPushTokens: { $in: invalidTokens } },
        });
        console.log(
          `[PUSH RECEIPT] 🧹 Removed ${invalidTokens.length} DeviceNotRegistered token(s) for user ${userIdForCleanup}`
        );
      } catch (cleanupError) {
        console.error("[PUSH RECEIPT] ❌ Failed to prune invalid tokens:", cleanupError.message);
      }
    }
  }, EXPO_RECEIPT_CHECK_DELAY_MS);

  if (typeof timer.unref === "function") {
    timer.unref();
  }
};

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
  const acceptedTickets = [];

  for (let i = 0; i < messages.length; i += EXPO_PUSH_CHUNK_SIZE) {
    const chunk = messages.slice(i, i + EXPO_PUSH_CHUNK_SIZE);

    try {
      const serializedChunk = JSON.stringify(chunk);
      console.log(
        `[PUSH] 📤 Sending Expo push batch (${chunk.length} msg(s), ${Buffer.byteLength(serializedChunk, "utf8")} bytes) for user=${userIdForCleanup || "n/a"}`
      );
      const response = await fetch(EXPO_PUSH_ENDPOINT, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Accept-Encoding": "gzip, deflate",
          "Content-Type": "application/json",
        },
        body: serializedChunk,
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
        const pushToken = chunk[idx]?.to;
        if (ticket?.status === "ok") {
          console.log(
            `[PUSH] ✅ Expo push ticket accepted (id: ${ticket.id || "n/a"}, token: ${pushToken?.slice(0, 28) || "unknown"}...)`
          );
          if (ticket.id && pushToken) {
            acceptedTickets.push({ id: ticket.id, token: pushToken });
          }
        } else if (ticket?.status === "error") {
          console.error(
            `[PUSH] ❌ Expo push ticket error for ${pushToken || "unknown"}:`,
            ticket?.message || "Unknown error",
            ticket?.details ? JSON.stringify(ticket.details) : ""
          );
          if (ticket?.details?.error === "DeviceNotRegistered" && pushToken) {
            invalidTokens.push(pushToken);
          }
        }
      });
    } catch (error) {
      console.error("[PUSH] ❌ Failed to send Expo push batch:", error.message);
    }
  }

  if (acceptedTickets.length > 0) {
    checkExpoPushReceiptsLater(acceptedTickets, userIdForCleanup);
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
 * Resolve receiver notification preferences, valid Expo push tokens, and sender profile.
 */
const resolvePushContext = async (senderId, receiverId, prefetchedSender) => {
  if (!senderId || !receiverId || String(senderId) === String(receiverId)) {
    return null;
  }

  const [receiver, sender] = await Promise.all([
    UserModel.findById(receiverId, "notificationsEnabled expoPushTokens").lean(),
    prefetchedSender
      ? Promise.resolve(prefetchedSender)
      : UserModel.findById(senderId, "fullName userId email avatarUrl about").lean(),
  ]);

  if (!receiver) {
    console.warn(`[PUSH] ⚠️ Skipped push: receiver ${receiverId} not found`);
    return null;
  }

  if (receiver.notificationsEnabled === false) {
    console.log(`[PUSH] 🔕 Skipped push: notifications disabled for receiver ${receiverId}`);
    return null;
  }

  const rawTokens = Array.isArray(receiver.expoPushTokens) ? receiver.expoPushTokens : [];
  const validTokens = rawTokens.filter(isValidExpoPushToken);
  console.log(
    `[PUSH] 🔍 Context for receiver ${receiverId}: notificationsEnabled=${receiver.notificationsEnabled !== false}, rawTokens=${rawTokens.length}, validTokens=${validTokens.length}`
  );
  if (validTokens.length === 0) {
    console.log(`[PUSH] ⚠️ Skipped push: no registered Expo push tokens for receiver ${receiverId}`);
    return null;
  }

  return { receiver, sender, validTokens };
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
    const context = await resolvePushContext(senderId, receiverId, prefetchedSender);
    if (!context) return;

    const { sender, validTokens } = context;
    const senderName = String(sender?.fullName || "New Message").slice(0, 80);
    const rawPreview =
      getConversationPreviewText(savedMessage || messagePayload) || "Sent you a message";
    const previewBody = String(rawPreview).slice(0, 240);
    const safeAvatar = sanitizeAvatarForPush(sender?.avatarUrl);
    if (sender?.avatarUrl && !safeAvatar) {
      console.log(
        `[PUSH] ✂️ Omitted oversized/data-URI sender avatar from message push payload (len=${String(sender.avatarUrl).length})`
      );
    }

    const notifications = validTokens.map((pushToken) => ({
      to: pushToken,
      sound: "default",
      title: senderName,
      body: previewBody,
      channelId: "default",
      priority: "high",
      ttl: 86400,
      mutableContent: true,
      _contentAvailable: true,
      data: {
        type: "chat_message",
        messageId: messagePayload?.id || "",
        userId: String(senderId),
        userName: senderName,
        userEmail: String(sender?.email || "").slice(0, 120),
        userAvatar: safeAvatar,
        userAbout: String(sender?.about || "").slice(0, 120),
        userHandle: String(sender?.userId || "").slice(0, 60),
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

/**
 * Send a high-priority push notification for an incoming voice or video call when receiver has no active socket.
 */
const sendCallPushNotification = async ({
  callerId,
  receiverId,
  callId,
  roomName,
  callType,
  caller: prefetchedCaller,
}) => {
  try {
    const context = await resolvePushContext(callerId, receiverId, prefetchedCaller);
    if (!context) return;

    const { sender: caller, validTokens } = context;
    const callerName = String(caller?.fullName || "Unknown Caller").slice(0, 80);
    const callLabel = callType === "video" ? "video" : "voice";
    const safeCallerAvatar = sanitizeAvatarForPush(caller?.avatarUrl);
    if (caller?.avatarUrl && !safeCallerAvatar) {
      console.log(
        `[PUSH] ✂️ Omitted oversized/data-URI caller avatar from call push payload (len=${String(caller.avatarUrl).length})`
      );
    }

    const notifications = validTokens.map((pushToken) => ({
      to: pushToken,
      sound: "default",
      title: callerName,
      body: `Incoming ${callLabel} call`,
      channelId: "default",
      priority: "high",
      ttl: 60,
      mutableContent: true,
      _contentAvailable: true,
      data: {
        type: "incoming_call",
        callId: String(callId),
        roomName: String(roomName),
        callType: callLabel,
        callerId: String(callerId),
        callerName,
        callerAvatar: safeCallerAvatar,
        callerHandle: String(caller?.userId || "").slice(0, 60),
      },
    }));

    await sendExpoPushMessages(notifications, receiverId);
    console.log(
      `[PUSH] 📞 Dispatched incoming ${callLabel} call push to ${validTokens.length} device(s) for user ${receiverId}`
    );
  } catch (error) {
    console.error("[PUSH] ❌ Error preparing incoming call push notification:", error.message);
  }
};

module.exports = {
  isValidExpoPushToken,
  sendMessagePushNotification,
  sendCallPushNotification,
};
