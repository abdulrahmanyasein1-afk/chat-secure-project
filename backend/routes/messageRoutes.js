// backend/routes/messageRoutes.js
import express from "express";
import Message from "../models/messageModel.js";
import { verifyToken } from "../controllers/authController.js";

const router = express.Router();

/**
 * الحصول على رسائل تخص محادثة معينة
 * NOTE: الرسائل تبقى مشفرة (ciphertext) — العميل يقوم بفك التشفير
 */
router.get("/conversation/:id", verifyToken, async (req, res) => {
  try {
    const convId = req.params.id;
    const messages = await Message.getMessagesByConversation(convId);
    res.json(messages); // ciphertext + iv only
  } catch (err) {
    console.error("Failed to fetch conversation messages:", err);
    res.status(500).json({ error: "Server error" });
  }
});

/**
 * الحصول على رسائل تخص مستخدم معين
 * (الرسائل المرسلة والمستلمة)
 */
router.get("/user/:username", verifyToken, async (req, res) => {
  try {
    const username = req.params.username;
    const messages = await Message.getMessagesForUser(username);
    res.json(messages);
  } catch (err) {
    console.error("Failed to fetch user messages:", err);
    res.status(500).json({ error: "Server error" });
  }
});

export default router;
