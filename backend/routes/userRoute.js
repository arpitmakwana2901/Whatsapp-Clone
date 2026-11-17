const express = require("express");
const { getAllUsers } = require("../controllers/userController");
const { register, login } = require("../controllers/authController");

const userRoute = express.Router();

// Get list of registered contacts
userRoute.get("/", getAllUsers);

// Backward compatibility redirects/aliases
userRoute.post("/registration", register);
userRoute.post("/login", login);

module.exports = userRoute;
