const mongoose = require("mongoose");
const UserModel = require("../model/userModel");
const { formatAuthUser } = require("../utils/userFormatter");

const parseOptionalBoolean = (val) => {
  if (typeof val === "boolean") return val;
  if (val === "true") return true;
  if (val === "false") return false;
  return undefined;
};

// Get all verified users for Chats contact list
const getAllUsers = async (req, res) => {
  const timestamp = new Date().toLocaleTimeString();
  try {
    console.log(`[BACKEND API] [${timestamp}] 👥 Fetching verified users list`);
    // Fetch only verified accounts
    const users = await UserModel.find(
      { isEmailVerified: true },
      { password: 0 }
    ).sort({ createdAt: -1 });

    const isOnlineFn = req.app.get("isUserOnline");

    const formattedUsers = users.map((u) => {
      const idStr = u._id.toString();
      const showLastSeen = u.showLastSeen !== false;
      const online = showLastSeen
        ? isOnlineFn
          ? isOnlineFn(idStr)
          : Boolean(u.isOnline)
        : false;

      return {
        _id: idStr,
        id: idStr,
        name: u.fullName || u.name,
        fullName: u.fullName || u.name,
        userId: u.userId,
        email: u.email,
        avatarUrl: u.avatarUrl || null,
        about: u.about || "Hey there! I am using TAVRA.",
        showLastSeen,
        isOnline: online,
        lastSeen: showLastSeen ? u.lastSeen || null : null,
        createdAt: u.createdAt,
      };
    });

    console.log(
      `[BACKEND API] [${timestamp}] Found ${formattedUsers.length} verified users in database`
    );
    return res.status(200).json({
      message: "Users fetched successfully",
      data: formattedUsers,
      success: true,
    });
  } catch (error) {
    console.error(`[BACKEND API] [${timestamp}] 🚨 Failed to fetch users:`, error.message);
    return res.status(500).json({
      message: "Failed to fetch users",
      error: error.message,
      success: false,
    });
  }
};

// Get single user online, last seen, and profile summary
const getUserStatus = async (req, res) => {
  const timestamp = new Date().toLocaleTimeString();
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID format",
      });
    }

    const user = await UserModel.findById(
      id,
      "isOnline lastSeen fullName userId email avatarUrl about showLastSeen"
    );
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const showLastSeen = user.showLastSeen !== false;
    const isOnlineFn = req.app.get("isUserOnline");
    const online = showLastSeen
      ? isOnlineFn
        ? isOnlineFn(id)
        : Boolean(user.isOnline)
      : false;

    return res.status(200).json({
      success: true,
      data: {
        userId: user._id.toString(),
        username: user.userId,
        fullName: user.fullName || user.name,
        name: user.fullName || user.name,
        email: user.email,
        avatarUrl: user.avatarUrl || null,
        about: user.about || "Hey there! I am using TAVRA.",
        showLastSeen,
        isOnline: online,
        lastSeen: showLastSeen && user.lastSeen ? user.lastSeen.toISOString() : null,
      },
    });
  } catch (error) {
    console.error(`[BACKEND API] [${timestamp}] 🚨 Failed to fetch user status:`, error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch user status",
      error: error.message,
    });
  }
};

/**
 * PATCH /user/profile
 * Update authenticated user's profile (fullName, about, avatarUrl or uploaded avatar file, privacy settings).
 */
const updateProfile = async (req, res) => {
  const timestamp = new Date().toLocaleTimeString();
  try {
    const currentUserId = req.user?.userId || req.user?.id;
    if (!currentUserId || !mongoose.Types.ObjectId.isValid(currentUserId)) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized: Invalid user session",
      });
    }

    const user = await UserModel.findById(currentUserId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const body = req.body || {};

    if (body.fullName !== undefined) {
      const trimmedName = String(body.fullName).trim();
      if (!trimmedName || trimmedName.length < 2) {
        return res.status(400).json({
          success: false,
          message: "Display name must be at least 2 characters long.",
        });
      }
      user.fullName = trimmedName.slice(0, 80);
    }

    if (body.about !== undefined) {
      user.about = String(body.about).trim().slice(0, 200);
    }

    if (req.file) {
      user.avatarUrl = `/uploads/${req.file.filename}`;
    } else if (body.avatarUrl !== undefined) {
      user.avatarUrl = body.avatarUrl ? String(body.avatarUrl).trim() : null;
    }

    const nextShowLastSeen = parseOptionalBoolean(body.showLastSeen);
    if (nextShowLastSeen !== undefined) {
      user.showLastSeen = nextShowLastSeen;
    }

    const nextShowReadReceipts = parseOptionalBoolean(body.showReadReceipts);
    if (nextShowReadReceipts !== undefined) {
      user.showReadReceipts = nextShowReadReceipts;
    }

    await user.save();

    const formattedUser = formatAuthUser(user);
    console.log(
      `[BACKEND API] [${timestamp}] ✅ Updated profile for ${user.userId} (${currentUserId})`
    );

    // Broadcast profile & visibility changes in real time
    const io = req.app?.get("io");
    const isOnlineFn = req.app?.get("isUserOnline");
    if (io) {
      io.emit("user_profile_updated", {
        userId: formattedUser.id,
        fullName: formattedUser.fullName,
        name: formattedUser.name,
        avatarUrl: formattedUser.avatarUrl,
        about: formattedUser.about,
        showLastSeen: formattedUser.showLastSeen,
        isOnline:
          formattedUser.showLastSeen && isOnlineFn
            ? isOnlineFn(formattedUser.id)
            : false,
        lastSeen:
          formattedUser.showLastSeen && user.lastSeen
            ? user.lastSeen.toISOString()
            : null,
      });
    }

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      user: formattedUser,
    });
  } catch (error) {
    console.error(`[BACKEND API] [${timestamp}] 🚨 Failed to update profile:`, error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to update profile",
      error: error.message,
    });
  }
};

module.exports = {
  getAllUsers,
  getUserStatus,
  updateProfile,
};
