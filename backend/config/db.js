const mongoose = require("mongoose");
const path = require("path");

if (!process.env.MONGO_URI) {
  require("dotenv").config({ path: path.join(__dirname, "../.env") });
}

const connection = async () => {
  const mongoUri = process.env.MONGO_URI;

  if (!mongoUri) {
    console.error("❌ MongoDB Error: MONGO_URI is missing in .env file");
    return;
  }

  try {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 5000,
    });
    console.log("✅ MongoDB Connected Successfully");
  } catch (error) {
    console.error("❌ MongoDB Connection Failed:", error.message);
    if (mongoUri.includes("mongodb+srv://")) {
      console.log("💡 Tip: If using MongoDB Atlas, go to Atlas Dashboard > 'Network Access' and whitelist your current IP (or Allow Access From Anywhere: 0.0.0.0/0).");
      console.log("💡 Tip: You also have local MongoDB running on your PC. You can switch to local URL in .env: mongodb://127.0.0.1:27017/whatsappclone");
    }
  }
};

module.exports = connection;
