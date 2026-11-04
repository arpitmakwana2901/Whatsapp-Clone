const express = require("express");
const auth = require("../middleware/auth");
const { getProducts } = require("../controllers/productController");

const productRouter = express.Router();

productRouter.get("/", auth, getProducts);

module.exports = productRouter;
