/**
 * Mobile SMS / Demo OTP Delivery Service
 * - Uses TextBee (free Android SIM gateway) if TEXTBEE_API_KEY is configured in backend/.env.
 * - Uses Fast2SMS if FAST2SMS_API_KEY is configured in backend/.env.
 * - Falls back to Demo OTP (console + dev response) when no SMS provider key is set.
 */
const formatE164ForSms = (mobileNumber) => {
  const cleaned = (mobileNumber || "").toString().trim().replace(/[\s\-().]/g, "");
  if (cleaned.startsWith("+")) return cleaned;
  const digits = cleaned.replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  return `+${digits}`;
};

const sendViaTextBee = async ({ mobileNumber, otp }) => {
  const apiKey = process.env.TEXTBEE_API_KEY?.trim();
  const deviceId = process.env.TEXTBEE_DEVICE_ID?.trim();
  const recipient = formatE164ForSms(mobileNumber);

  const payload = {
    recipients: [recipient],
    message: `Your TAVRA verification OTP is: ${otp}. Valid for 5 minutes.`,
    ...(deviceId ? { deviceId } : {}),
  };

  const endpoint = deviceId
    ? `https://api.textbee.dev/api/v1/gateway/devices/${encodeURIComponent(deviceId)}/send-sms`
    : "https://api.textbee.dev/api/v1/gateway/send-sms";

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const errMsg =
      data?.message || data?.error || `TextBee HTTP ${response.status}`;
    throw new Error(`TextBee SMS failed: ${errMsg}`);
  }

  return {
    delivered: true,
    provider: "textbee",
    response: data,
  };
};

const sendViaFast2Sms = async ({ mobileNumber, otp }) => {
  const apiKey = process.env.FAST2SMS_API_KEY?.trim();
  const digits = (mobileNumber || "").replace(/\D/g, "").slice(-10);

  const response = await fetch("https://www.fast2sms.com/dev/bulkV2", {
    method: "POST",
    headers: {
      authorization: apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      route: "q",
      message: `Your TAVRA verification OTP is: ${otp}. Valid for 5 minutes.`,
      flash: 0,
      numbers: digits,
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || data?.return === false) {
    const errMsg =
      (Array.isArray(data?.message) ? data.message[0] : data?.message) ||
      `Fast2SMS HTTP ${response.status}`;
    throw new Error(`Fast2SMS failed: ${errMsg}`);
  }

  return {
    delivered: true,
    provider: "fast2sms",
    response: data,
  };
};

const sendMobileOtpSms = async ({ mobileNumber, otp, fullName }) => {
  const isProduction = process.env.NODE_ENV === "production";
  const isTest = process.env.NODE_ENV === "test";
  const timestamp = new Date().toLocaleTimeString();

  if (!isTest && process.env.TEXTBEE_API_KEY?.trim()) {
    const result = await sendViaTextBee({ mobileNumber, otp });
    console.log(
      `[SMS OTP] [${timestamp}] 📲 Real SMS sent via TextBee to ${mobileNumber}`
    );
    return result;
  }

  if (!isTest && process.env.FAST2SMS_API_KEY?.trim()) {
    const result = await sendViaFast2Sms({ mobileNumber, otp });
    console.log(
      `[SMS OTP] [${timestamp}] 📲 Real SMS sent via Fast2SMS to ${mobileNumber}`
    );
    return result;
  }

  if (!isProduction) {
    console.log(
      `[DEMO OTP] [${timestamp}] 📱 Demo OTP for ${fullName || "User"} (${mobileNumber}): ${otp}`
    );
  }

  return {
    delivered: true,
    provider: "demo",
    ...(isProduction ? {} : { demoOtp: otp, devOtp: otp }),
  };
};

module.exports = {
  sendMobileOtpSms,
};
