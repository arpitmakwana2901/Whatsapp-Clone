const express = require("express");
const auth = require("../middleware/auth");
const upload = require("../utils/uploadMiddleware");
const {
  getAllUsers,
  getUserStatus,
  updateProfile,
  registerPushToken,
  removePushToken,
} = require("../controllers/userController");
const { register, login } = require("../controllers/authController");

const userRoute = express.Router();

// Get list of registered contacts
userRoute.get("/", getAllUsers);

// Update current authenticated user's profile & privacy settings
userRoute.patch("/profile", auth, upload.single("avatar"), updateProfile);

// Register or remove Expo push notification tokens
userRoute.post("/push-token", auth, registerPushToken);
userRoute.delete("/push-token", auth, removePushToken);

// Get single user online / last seen status
userRoute.get("/:id/status", getUserStatus);
userRoute.get("/status/:id", getUserStatus);

// Backward compatibility redirects/aliases
userRoute.post("/registration", register);
userRoute.post("/login", login);

module.exports = userRoute;
