// ========================
// server.js (FINAL VERSION)
// ========================

import express from "express";
import http from "http";
import { Server } from "socket.io";
import cors from "cors";
import path from "path";
import dotenv from "dotenv";
import authRoutes from "./routes/authRoutes.js";
import messageRoutes from "./routes/messageRoutes.js";

import db from "./data/db.js";
import Message from "./models/messageModel.js";
import UserKey from "./models/userKeyModel.js";

dotenv.config();

// -----------------------
//  APP + SOCKET
// -----------------------
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(process.cwd(), "public")));

app.use("/api/auth", authRoutes);
app.use("/api/messages", messageRoutes);

app.get("/", (req, res) => {
  res.sendFile(path.join(process.cwd(), "public", "index.html"));
});

// Test DB connection
(async () => {
  try {
    const [rows] = await db.query("SELECT 1 AS result");
    console.log("✅ MySQL connected, test result:", rows[0].result);
  } catch (err) {
    console.error("❌ MySQL connection error:", err.message);
  }
})();

// ---------------------------
// PUBLIC KEY STORAGE (MySQL)
// ---------------------------
app.post("/api/uploadKey", async (req, res) => {
  const { username, publicKeyBase64 } = req.body;

  if (!username || !publicKeyBase64)
    return res.status(400).json({ error: "username + key required" });

  await UserKey.upsertUserKey({ username, publicKeyBase64 });
  console.log(`🔑 Saved public key for ${username}`);

  res.json({ ok: true });
});

app.get("/api/userKey/:username", async (req, res) => {
  const pub = await UserKey.getPublicKeyByUsername(req.params.username);
  if (!pub) return res.status(404).json({ error: "Key not found" });
  res.json({ publicKeyBase64: pub });
});

// ---------------------------
// ONLINE USERS
// ---------------------------
const onlineUsers = new Map(); // socketId → { username }

io.on("connection", (socket) => {
  console.log("🟢 User connected:", socket.id);

  // When client registers
  socket.on("register", (username) => {
    if (!username) return;
    onlineUsers.set(socket.id, { username });
    console.log(`register: ${username} -> ${socket.id}`);
    io.emit("onlineUsers", Array.from(onlineUsers.values()));
  });

  // -------------------------
  // HANDLE ANY MESSAGE
  // -------------------------
  socket.on("sendMessage", async (msg) => {
    try {
      // msg = { from, to?, content, iv?, time }

      const isPrivate = !!msg.to;

      // 1️⃣ SAVE MESSAGE INTO MYSQL
      await Message.createMessage({
        conversationId: null,
        senderUsername: msg.from,
        recipientUsername: msg.to || null,
        ciphertext: msg.content,
        iv: msg.iv || null,
      });

      console.log(
        `💾 Saved ${isPrivate ? "PRIVATE" : "PUBLIC"} message → MySQL from ${msg.from} ${msg.to ? "to " + msg.to : ""
        }`
      );

      // 2️⃣ SEND TO RECEIVERS IN REALTIME
      if (isPrivate) {
        for (const [sid, user] of onlineUsers.entries()) {
          if (user.username === msg.to || user.username === msg.from)
            io.to(sid).emit("incomingMessage", msg);
        }
      } else {
        // PUBLIC MESSAGE → broadcast
        io.emit("newMessage", msg);
      }
    } catch (err) {
      console.error("❌ Error storing message:", err);
    }
  });

  // Disconnect
  socket.on("disconnect", () => {
    const u = onlineUsers.get(socket.id);
    onlineUsers.delete(socket.id);
    io.emit("onlineUsers", Array.from(onlineUsers.values()));
    console.log(`🔴 ${u?.username || "Unknown"} disconnected`);
  });
});

// ---------------------------
// START SERVER
// ---------------------------
const PORT = process.env.PORT || 3000;
server.listen(PORT, () =>
  console.log(`🚀 Server running: http://localhost:${PORT}`)
);
