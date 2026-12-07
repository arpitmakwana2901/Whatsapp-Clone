const express = require("express");
const auth = require("../middleware/auth");
const upload = require("../utils/uploadMiddleware");
const {
  createStatus,
  getStatuses,
  viewStatus,
  deleteStatus,
} = require("../controllers/statusController");

const statusRoute = express.Router();

// GET /statuses - Fetch active (non-expired) statuses grouped into myStatuses and updates
statusRoute.get("/", auth, getStatuses);

// POST /statuses - Create a text or image status (24h expiry)
statusRoute.post("/", auth, upload.single("file"), createStatus);

// POST /statuses/:statusId/view - Record a view on an active status
statusRoute.post("/:statusId/view", auth, viewStatus);

// DELETE /statuses/:statusId - Delete a status owned by the authenticated user
statusRoute.delete("/:statusId", auth, deleteStatus);

module.exports = statusRoute;
