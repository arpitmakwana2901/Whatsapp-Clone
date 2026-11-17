const nodemailer = require("nodemailer");

/**
 * Creates and returns configured Nodemailer transporter.
 * If NODE_ENV === 'test', uses built-in jsonTransport.
 * For Gmail, uses secure service: 'gmail' with connection pooling and timeouts.
 */
const getTransporter = () => {
  // Unit test environment
  if (process.env.NODE_ENV === "test") {
    return {
      transporter: nodemailer.createTransport({ jsonTransport: true }),
      fromAddress:
        process.env.EMAIL_FROM ||
        '"WhatsApp Clone" <no-reply@whatsappclone.com>',
      isTest: true,
    };
  }

  const host = process.env.SMTP_HOST || "smtp.gmail.com";
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();

  // If credentials are not configured, notify the developer explicitly
  if (!user || !pass) {
    throw new Error(
      "SMTP_PASS or SMTP_USER is missing in backend/.env. To send real OTPs to your Gmail inbox, please set SMTP_USER and your 16-character Google App Password in backend/.env.",
    );
  }

  const isGmail = host.includes("gmail") || user.endsWith("@gmail.com");

  const transporter = isGmail
    ? nodemailer.createTransport({
        service: "gmail",
        auth: { user, pass },
        pool: true,
        maxConnections: 3,
        connectionTimeout: 15000,
        greetingTimeout: 15000,
      })
    : nodemailer.createTransport({
        host,
        port: parseInt(process.env.SMTP_PORT || "465", 10),
        secure: parseInt(process.env.SMTP_PORT || "465", 10) === 465,
        auth: { user, pass },
        connectionTimeout: 15000,
        greetingTimeout: 15000,
      });

  return {
    transporter,
    fromAddress: process.env.EMAIL_FROM || `"WhatsApp Clone" <${user}>`,
    isTest: false,
  };
};

/**
 * Sends a real 6-digit OTP verification email to the user.
 *
 * @param {string} email - Recipient email address
 * @param {string} otp - 6-digit verification code
 * @param {string} fullName - Recipient's name
 */
const sendVerificationEmail = async (email, otp, fullName = "User") => {
  const timestamp = new Date().toLocaleTimeString();
  console.log(
    `[EMAIL SERVICE] [${timestamp}] 📧 Preparing verification email for: ${email}`,
  );

  // Highlight OTP code in terminal logs so developer can see it immediately during testing
  console.log(
    "\n=================================================================",
  );
  console.log(`[EMAIL SERVICE] 🔑 DISPATCHING OTP FOR: ${email}`);
  console.log(`[EMAIL SERVICE] 🔑 VERIFICATION CODE: ${otp}`);
  console.log(
    "=================================================================\n",
  );

  let transporterInfo;
  try {
    transporterInfo = getTransporter();
  } catch (configErr) {
    console.error(
      `[EMAIL SERVICE] ❌ SMTP Configuration Error: ${configErr.message}`,
    );
    throw configErr;
  }

  const { transporter, fromAddress, isTest } = transporterInfo;

  const htmlContent = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Email Verification Code</title>
      <style>
        body {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
          background-color: #ECE5DD;
          margin: 0;
          padding: 20px;
        }
        .container {
          max-width: 500px;
          margin: 0 auto;
          background-color: #FFFFFF;
          border-radius: 12px;
          overflow: hidden;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
        }
        .header {
          background-color: #008069;
          padding: 24px;
          text-align: center;
          color: #FFFFFF;
        }
        .header h1 {
          margin: 0;
          font-size: 24px;
          letter-spacing: 0.5px;
        }
        .content {
          padding: 28px 24px;
          color: #111B21;
        }
        .greeting {
          font-size: 16px;
          margin-bottom: 12px;
        }
        .text {
          font-size: 14px;
          color: #54656F;
          line-height: 1.6;
          margin-bottom: 24px;
        }
        .otp-box {
          background-color: #F0F2F5;
          border: 1px dashed #008069;
          border-radius: 8px;
          padding: 18px;
          text-align: center;
          margin: 20px 0;
        }
        .otp-code {
          font-size: 34px;
          font-weight: 700;
          letter-spacing: 8px;
          color: #008069;
          margin: 0;
        }
        .expiry-note {
          font-size: 12px;
          color: #8696A0;
          margin-top: 8px;
        }
        .security-warning {
          background-color: #FFF3CD;
          border-left: 4px solid #FFC107;
          padding: 12px;
          border-radius: 4px;
          font-size: 12px;
          color: #856404;
          margin-top: 20px;
        }
        .footer {
          background-color: #F0F2F5;
          padding: 16px;
          text-align: center;
          font-size: 12px;
          color: #8696A0;
        }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>WhatsApp Clone</h1>
        </div>
        <div class="content">
          <div class="greeting">Hello <strong>${fullName}</strong>,</div>
          <p class="text">
            Thank you for registering with WhatsApp Clone! Please use the following 6-digit verification code to complete your email verification and activate your account:
          </p>
          <div class="otp-box">
            <div class="otp-code">${otp}</div>
            <div class="expiry-note">⏱️ Valid for 5 minutes only</div>
          </div>
          <div class="security-warning">
            🔒 <strong>Security Warning:</strong> Never share this verification code with anyone. WhatsApp staff will never ask you for your code.
          </div>
        </div>
        <div class="footer">
          &copy; ${new Date().getFullYear()} WhatsApp Clone. All rights reserved.
        </div>
      </div>
    </body>
    </html>
  `;

  const textContent = `Hello ${fullName},\n\nYour WhatsApp Clone verification code is: ${otp}\n\nThis code will expire in 5 minutes. Never share this code with anyone.\n\nThank you,\nWhatsApp Clone Team`;

  const mailOptions = {
    from: fromAddress,
    to: email,
    subject: `Your WhatsApp Verification Code: ${otp}`,
    text: textContent,
    html: htmlContent,
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log(
      `[EMAIL SERVICE] [${timestamp}] ✅ Verification email delivered successfully to ${email} (Message ID: ${info.messageId || "dispatched"})`,
    );

    return {
      success: true,
      messageId: info.messageId,
      isTest,
    };
  } catch (error) {
    console.error(
      `[EMAIL SERVICE] [${timestamp}] ❌ Failed to send email to ${email}:`,
      error.message,
    );
    throw new Error(
      `Email delivery failed: ${error.message}. Please check your SMTP settings in backend/.env.`,
    );
  }
};

module.exports = {
  sendVerificationEmail,
};
