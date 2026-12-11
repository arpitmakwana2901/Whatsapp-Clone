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

    // Ensure email_1 index is sparse so mobile-only users without email don't collide on null
    try {
      const usersCollection = mongoose.connection.collection("users");
      const indexes = await usersCollection.indexes();
      const emailIdx = indexes.find((idx) => idx.name === "email_1");
      if (emailIdx && !emailIdx.sparse) {
        await usersCollection.dropIndex("email_1");
        await usersCollection.createIndex(
          { email: 1 },
          { unique: true, sparse: true, background: true }
        );
        console.log("🔧 Migrated users.email_1 index to sparse unique");
      }
    } catch (idxErr) {
      // Ignore if collection does not exist yet
      if (idxErr?.codeName !== "NamespaceNotFound") {
        console.warn("⚠️ Index check warning:", idxErr.message);
      }
    }
  } catch (error) {
    console.error("❌ MongoDB Connection Failed:", error.message);
    if (mongoUri.includes("mongodb+srv://")) {
      console.log("💡 Tip: If using MongoDB Atlas, go to Atlas Dashboard > 'Network Access' and whitelist your current IP (or Allow Access From Anywhere: 0.0.0.0/0).");
      console.log("💡 Tip: You also have local MongoDB running on your PC. You can switch to local URL in .env: mongodb://127.0.0.1:27017/whatsappclone");
    }
  }
};

module.exports = connection;
