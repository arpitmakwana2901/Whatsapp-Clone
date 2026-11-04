const jwt = require("jsonwebtoken");

const auth = (req, res, next) => {
  try {
    const token = req.headers.authorization;
    if (!token) {
      return res.status(401).json({
        message: "No token provided",
        success: false,
      });
    }

    const tokenPart = token.includes(" ") ? token.split(" ")[1] : token;
    const secret = process.env.JWT_SECRET || "arpit123";
    let decoded = jwt.verify(tokenPart, secret);

    if (!decoded) {
      return res.status(403).json({ message: "Invalid token", success: false });
    }

    req.user = decoded;
    next();
  } catch (error) {
    return res.status(400).json({
      message: "Bad Request",
      success: false,
      error: error.message,
    });
  }
};

module.exports = auth;
