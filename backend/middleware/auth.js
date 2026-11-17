const jwt = require("jsonwebtoken");

const auth = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      return res.status(401).json({
        message: "Access denied. No authorization token provided.",
        success: false,
      });
    }

    const token = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : authHeader.trim();

    if (!token) {
      return res.status(401).json({
        message: "Access denied. Token is empty.",
        success: false,
      });
    }

    const secret = process.env.JWT_SECRET || "arpit123";
    const decoded = jwt.verify(token, secret);

    if (!decoded) {
      return res.status(403).json({
        message: "Invalid token.",
        success: false,
      });
    }

    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({
      message: "Authentication failed. Invalid or expired token.",
      success: false,
      error: error.message,
    });
  }
};

module.exports = auth;
