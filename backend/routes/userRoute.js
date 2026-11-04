const express = require("express");
const {
  registerUser,
  loginUser,
  getAllUsers,
} = require("../controllers/userController");

const userRoute = express.Router();

userRoute.post("/registration", registerUser);
userRoute.post("/login", loginUser);
userRoute.get("/print", getAllUsers);

module.exports = userRoute;