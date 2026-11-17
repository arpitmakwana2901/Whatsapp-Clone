const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const UserModel = require("../model/userModel");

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

    const formattedUsers = users.map((u) => ({
      _id: u._id.toString(),
      id: u._id.toString(),
      name: u.fullName || u.name,
      fullName: u.fullName || u.name,
      userId: u.userId,
      email: u.email,
      createdAt: u.createdAt,
    }));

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

module.exports = {
  getAllUsers,
};
