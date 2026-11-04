const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const UserModel = require("../model/userModel");

// Register a new user
const registerUser = async (req, res) => {
  const timestamp = new Date().toLocaleTimeString();
  try {
    const { name, email, password } = req.body;
    console.log(`[BACKEND AUTH] [${timestamp}] 📝 Registration attempt received for: ${email} (Name: ${name})`);

    if (!name || !email || !password) {
      console.warn(`[BACKEND AUTH] [${timestamp}] ⚠️ Registration rejected: Missing required fields (name, email, or password)`);
      return res.status(400).json({
        message: "Please fill all required fields",
        success: false,
      });
    }

    const findUser = await UserModel.findOne({ email });
    if (findUser) {
      console.warn(`[BACKEND AUTH] [${timestamp}] ❌ Registration rejected: Email already registered (${email})`);
      return res.status(409).json({
        message: "Email already registered",
        success: false,
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    req.body.password = hashedPassword;

    const createdUser = await UserModel.create(req.body);
    console.log(`[BACKEND AUTH] [${timestamp}] ✅ User registered successfully: ${email} (ID: ${createdUser._id})`);

    return res.status(201).json({
      message: "User registered successfully",
      user: { id: createdUser._id, name, email },
      success: true,
    });
  } catch (error) {
    console.error(`[BACKEND AUTH] [${timestamp}] 🚨 Server error during registration:`, error.message);
    return res.status(500).json({
      message: "Server error",
      error: error.message,
      success: false,
    });
  }
};

// Login an existing user
const loginUser = async (req, res) => {
  const timestamp = new Date().toLocaleTimeString();
  try {
    const { email, password } = req.body;
    console.log(`[BACKEND AUTH] [${timestamp}] 🔑 Login attempt received for: ${email}`);

    if (!email || !password) {
      console.warn(`[BACKEND AUTH] [${timestamp}] ⚠️ Login rejected: Email and password are required`);
      return res.status(400).json({
        message: "Email and password are required",
        success: false,
      });
    }

    const userData = await UserModel.findOne({ email });

    if (!userData) {
      console.warn(`[BACKEND AUTH] [${timestamp}] ❌ Login failed: User not found for email "${email}"`);
      return res.status(404).json({
        message: "User not found. Please register first.",
        success: false,
      });
    }

    const matchedPassword = await bcrypt.compare(password, userData.password);

    if (!matchedPassword) {
      console.warn(`[BACKEND AUTH] [${timestamp}] ❌ Login failed: Invalid password provided for email "${email}"`);
      return res.status(401).json({
        message: "Invalid password. Please check your credentials.",
        success: false,
      });
    }

    const jwtSecret = process.env.JWT_SECRET || "arpit123";
    const token = jwt.sign(
      { userId: userData._id, email: userData.email, name: userData.name },
      jwtSecret,
      { expiresIn: "24h" }
    );

    console.log(`[BACKEND AUTH] [${timestamp}] ✅ Login successful for: ${email} (User ID: ${userData._id})`);

    return res.status(200).json({
      message: "Login successful",
      token,
      user: {
        id: userData._id,
        name: userData.name,
        email: userData.email,
      },
      success: true,
    });
  } catch (error) {
    console.error(`[BACKEND AUTH] [${timestamp}] 🚨 Server error during login:`, error.message);
    return res.status(500).json({
      message: "Server error",
      error: error.message,
      success: false,
    });
  }
};

// Get all users
const getAllUsers = async (req, res) => {
  const timestamp = new Date().toLocaleTimeString();
  try {
    console.log(`[BACKEND API] [${timestamp}] 👥 Fetching registered users list`);
    const users = await UserModel.find({}, { password: 0 });
    console.log(`[BACKEND API] [${timestamp}] Found ${users.length} users in database`);
    return res.status(200).json({
      message: "Users fetched successfully",
      data: users,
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
  registerUser,
  loginUser,
  getAllUsers,
};
