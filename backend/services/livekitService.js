const { AccessToken } = require("livekit-server-sdk");

const getLiveKitConfig = () => {
  const url = (process.env.LIVEKIT_URL || "").trim();
  const apiKey = (process.env.LIVEKIT_API_KEY || "").trim();
  const apiSecret = (process.env.LIVEKIT_API_SECRET || "").trim();

  return {
    url,
    apiKey,
    apiSecret,
    configured: Boolean(url && apiKey && apiSecret),
  };
};

/**
 * Generate a scoped LiveKit participant JWT for joining a call room.
 * Gracefully returns { configured: false, url: null, token: null } when LiveKit env vars are not set yet.
 */
const createCallParticipantToken = async ({
  roomName,
  identity,
  name,
  metadata,
}) => {
  const { url, apiKey, apiSecret, configured } = getLiveKitConfig();
  if (!configured) {
    console.warn(
      `[LIVEKIT] ⚠️ LiveKit not configured (hasUrl=${Boolean(url)}, hasApiKey=${Boolean(
        apiKey
      )}, hasApiSecret=${Boolean(apiSecret)}) for room=${roomName}, identity=${identity}`
    );
    return {
      configured: false,
      url: null,
      token: null,
    };
  }

  try {
    const at = new AccessToken(apiKey, apiSecret, {
      identity: String(identity),
      name: name ? String(name) : String(identity),
      metadata: metadata ? JSON.stringify(metadata) : undefined,
      ttl: "2h",
    });

    at.addGrant({
      roomJoin: true,
      room: String(roomName),
      canPublish: true,
      canSubscribe: true,
    });

    const token = await at.toJwt();
    console.log(
      `[LIVEKIT] 🎟️ Generated token: room=${roomName}, identity=${identity}, url=${url}, tokenLen=${token.length}`
    );
    return {
      configured: true,
      url,
      token,
    };
  } catch (error) {
    console.error(
      `[LIVEKIT] ❌ Failed to generate participant token for room=${roomName}, identity=${identity}:`,
      error.message
    );
    return {
      configured: false,
      url: null,
      token: null,
    };
  }
};

module.exports = {
  getLiveKitConfig,
  createCallParticipantToken,
};
