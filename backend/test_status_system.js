// backend/test_status_system.js
// Automated verification script for WhatsApp-style Status creation, 24h expiry filtering, view tracking, and deletion.

process.env.NODE_ENV = "test";
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const mongoose = require("mongoose");
const assert = require("assert");

const connection = require("./config/db");
const UserModel = require("./model/userModel");
const StatusModel = require("./model/statusModel");
const {
  createStatus,
  getStatuses,
  viewStatus,
  deleteStatus,
} = require("./controllers/statusController");

function createMockIo() {
  const globalEvents = [];
  const roomEvents = [];

  return {
    globalEvents,
    roomEvents,
    emit(event, payload) {
      globalEvents.push({ event, payload });
    },
    to(roomId) {
      return {
        emit(event, payload) {
          roomEvents.push({ roomId: String(roomId), event, payload });
        },
      };
    },
    clear() {
      globalEvents.length = 0;
      roomEvents.length = 0;
    },
  };
}

function createMockReqRes({ userId, body = {}, params = {}, file = null, io = null }) {
  const req = {
    user: { userId: String(userId), id: String(userId) },
    body,
    params,
    file,
    app: {
      get(key) {
        return key === "io" ? io : null;
      },
    },
  };
  let statusCode = 200;
  let data = null;
  const res = {
    status(code) {
      statusCode = code;
      return res;
    },
    json(payload) {
      data = payload;
      return res;
    },
    getStatusCode: () => statusCode,
    getData: () => data,
  };
  return { req, res };
}

async function runTests() {
  console.log("==========================================================");
  console.log("   TAVRA STATUS UPDATES TEST SUITE");
  console.log("==========================================================\n");

  await connection();

  const ts = Date.now();
  const createdUserIds = [];
  const createdStatusIds = [];
  const mockIo = createMockIo();

  try {
    const [owner, friend] = await UserModel.create([
      {
        fullName: "Status Owner",
        userId: `status_owner_${ts}`,
        email: `status_owner_${ts}@example.com`,
        mobileNumber: `+9197${ts.toString().slice(-8)}`,
        password: "hashed_password",
        isEmailVerified: true,
      },
      {
        fullName: "Status Friend",
        userId: `status_friend_${ts}`,
        email: `status_friend_${ts}@example.com`,
        mobileNumber: `+9196${ts.toString().slice(-8)}`,
        password: "hashed_password",
        isEmailVerified: true,
      },
    ]);

    const ownerId = owner._id.toString();
    const friendId = friend._id.toString();
    createdUserIds.push(owner._id, friend._id);

    // 1. Empty text status validation
    console.log("▶ TEST 1: Reject empty text status...");
    {
      const { req, res } = createMockReqRes({
        userId: ownerId,
        body: { type: "text", text: "   " },
        io: mockIo,
      });
      await createStatus(req, res);
      assert.strictEqual(res.getStatusCode(), 400);
      assert.strictEqual(res.getData().success, false);
      console.log("  ✅ PASS: Empty text status rejected with 400");
    }

    // 2. Create text status + Socket.IO status:created
    console.log("\n▶ TEST 2: Create text status & emit status:created...");
    let textStatusId;
    {
      const { req, res } = createMockReqRes({
        userId: ownerId,
        body: {
          type: "text",
          text: "Hello from TAVRA Status!",
          backgroundColors: ["#EC4899", "#8B5CF6"],
        },
        io: mockIo,
      });
      await createStatus(req, res);
      assert.strictEqual(res.getStatusCode(), 201);
      const payload = res.getData();
      assert.strictEqual(payload.success, true);
      assert.strictEqual(payload.data.type, "text");
      assert.strictEqual(payload.data.text, "Hello from TAVRA Status!");
      assert.deepStrictEqual(payload.data.backgroundColors, ["#EC4899", "#8B5CF6"]);
      const ttlMs =
        new Date(payload.data.expiresAt).getTime() -
        new Date(payload.data.createdAt).getTime();
      assert.ok(ttlMs >= 23 * 60 * 60 * 1000 && ttlMs <= 25 * 60 * 60 * 1000);
      textStatusId = payload.data.id;
      createdStatusIds.push(textStatusId);

      assert.strictEqual(mockIo.globalEvents.length, 1);
      assert.strictEqual(mockIo.globalEvents[0].event, "status:created");
      console.log(`  ✅ PASS: Text status created (id=${textStatusId})`);
    }

    // 3. Create photo status (mock uploaded image file) & reject expired status from feed
    console.log("\n▶ TEST 3: Create photo status & verify expired statuses are excluded...");
    let photoStatusId;
    {
      const { req, res } = createMockReqRes({
        userId: ownerId,
        body: { type: "image", caption: "Sunset view" },
        file: {
          filename: `test-nonexistent-${ts}.jpg`,
          mimetype: "image/jpeg",
          path: path.join(__dirname, "uploads", `test-nonexistent-${ts}.jpg`),
        },
        io: mockIo,
      });
      await createStatus(req, res);
      assert.strictEqual(res.getStatusCode(), 201);
      const payload = res.getData();
      assert.strictEqual(payload.data.type, "image");
      assert.strictEqual(payload.data.mediaUrl, `/uploads/test-nonexistent-${ts}.jpg`);
      assert.strictEqual(payload.data.text, "Sunset view");
      photoStatusId = payload.data.id;
      createdStatusIds.push(photoStatusId);

      const expiredDoc = await StatusModel.create({
        userId: ownerId,
        type: "text",
        text: "Old expired status",
        expiresAt: new Date(Date.now() - 60 * 1000),
      });
      createdStatusIds.push(expiredDoc._id);
      console.log("  ✅ PASS: Photo status created & expired status seeded");
    }

    // 4. GET /statuses grouping (owner vs friend)
    console.log("\n▶ TEST 4: GET /statuses returns grouped myStatuses & updates...");
    {
      const { req: ownerReq, res: ownerRes } = createMockReqRes({ userId: ownerId });
      await getStatuses(ownerReq, ownerRes);
      assert.strictEqual(ownerRes.getStatusCode(), 200);
      const ownerFeed = ownerRes.getData().data;
      const myIds = ownerFeed.myStatuses.map((s) => s.id);
      assert.ok(myIds.includes(textStatusId));
      assert.ok(myIds.includes(photoStatusId));
      assert.strictEqual(myIds.length, 2, "Expired status must not appear in myStatuses");

      const { req: friendReq, res: friendRes } = createMockReqRes({ userId: friendId });
      await getStatuses(friendReq, friendRes);
      assert.strictEqual(friendRes.getStatusCode(), 200);
      const friendFeed = friendRes.getData().data;
      assert.strictEqual(friendFeed.myStatuses.length, 0);
      const ownerBucket = friendFeed.updates.find((b) => b.user.id === ownerId);
      assert.ok(ownerBucket, "Friend should see owner's active statuses in updates");
      assert.strictEqual(ownerBucket.statuses.length, 2);
      assert.strictEqual(ownerBucket.hasUnviewed, true);
      console.log("  ✅ PASS: Active statuses grouped accurately for owner and friend");
    }

    // 5. View tracking & Socket.IO status:viewed
    console.log("\n▶ TEST 5: POST /statuses/:statusId/view records unique viewer & emits status:viewed...");
    {
      mockIo.clear();
      const { req: viewReq, res: viewRes } = createMockReqRes({
        userId: friendId,
        params: { statusId: textStatusId },
        io: mockIo,
      });
      await viewStatus(viewReq, viewRes);
      assert.strictEqual(viewRes.getStatusCode(), 200);
      assert.strictEqual(viewRes.getData().data.viewsCount, 1);
      assert.strictEqual(mockIo.roomEvents.length, 1);
      assert.strictEqual(mockIo.roomEvents[0].roomId, ownerId);
      assert.strictEqual(mockIo.roomEvents[0].event, "status:viewed");

      // Duplicate view by same friend should not duplicate viewer entry
      mockIo.clear();
      const { req: dupReq, res: dupRes } = createMockReqRes({
        userId: friendId,
        params: { statusId: textStatusId },
        io: mockIo,
      });
      await viewStatus(dupReq, dupRes);
      assert.strictEqual(dupRes.getStatusCode(), 200);
      assert.strictEqual(dupRes.getData().data.viewsCount, 1);
      assert.strictEqual(mockIo.roomEvents.length, 0);

      // Owner sees viewer details; friend does not
      const { req: ownerReq, res: ownerRes } = createMockReqRes({ userId: ownerId });
      await getStatuses(ownerReq, ownerRes);
      const viewedTextStatus = ownerRes.getData().data.myStatuses.find(
        (s) => s.id === textStatusId
      );
      assert.strictEqual(viewedTextStatus.viewsCount, 1);
      assert.strictEqual(viewedTextStatus.viewers[0].userId, friendId);
      console.log("  ✅ PASS: Unique viewer recorded and visible only to status owner");
    }

    // 6. Owner-only delete & status:deleted
    console.log("\n▶ TEST 6: DELETE /statuses/:statusId enforces ownership & emits status:deleted...");
    {
      const { req: badReq, res: badRes } = createMockReqRes({
        userId: friendId,
        params: { statusId: textStatusId },
        io: mockIo,
      });
      await deleteStatus(badReq, badRes);
      assert.strictEqual(badRes.getStatusCode(), 403);

      mockIo.clear();
      const { req: delReq, res: delRes } = createMockReqRes({
        userId: ownerId,
        params: { statusId: textStatusId },
        io: mockIo,
      });
      await deleteStatus(delReq, delRes);
      assert.strictEqual(delRes.getStatusCode(), 200);
      assert.strictEqual(mockIo.globalEvents.length, 1);
      assert.strictEqual(mockIo.globalEvents[0].event, "status:deleted");
      assert.strictEqual(mockIo.globalEvents[0].payload.statusId, textStatusId);
      console.log("  ✅ PASS: Non-owner blocked (403) and owner deleted status cleanly");
    }

    console.log("\n==========================================================");
    console.log("   🎉 ALL 6 STATUS SYSTEM TESTS PASSED!");
    console.log("==========================================================");
  } catch (err) {
    console.error("\n❌ TEST SUITE FAILED:", err);
    process.exitCode = 1;
  } finally {
    if (createdStatusIds.length > 0) {
      await StatusModel.deleteMany({ _id: { $in: createdStatusIds } }).catch(() => { });
    }
    if (createdUserIds.length > 0) {
      await UserModel.deleteMany({ _id: { $in: createdUserIds } }).catch(() => { });
    }
    await mongoose.connection.close();
    process.exit(process.exitCode || 0);
  }
}

runTests();
