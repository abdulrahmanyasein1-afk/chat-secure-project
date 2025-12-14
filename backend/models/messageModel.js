// backend/models/messageModel.js
import db from "../data/db.js";

/**
 * حفظ الرسالة المشفرة في قاعدة البيانات
 * ciphertext = المحتوى المشفر (base64)
 * iv = متجه التهيئة (base64)
 */
async function createMessage({
  conversationId = null,
  senderUsername,
  recipientUsername = null,
  ciphertext,
  iv = null,
}) {
  const [result] = await db.query(
    `
    INSERT INTO messages
      (conversation_id, sender_username, recipient_username, ciphertext, iv, created_at)
    VALUES (?, ?, ?, ?, ?, NOW())
    `,
    [
      conversationId,
      senderUsername,
      recipientUsername,
      ciphertext,
      iv,
    ]
  );

  return {
    id: result.insertId,
    conversationId,
    senderUsername,
    recipientUsername,
    ciphertext,
    iv,
  };
}

/**
 * جلب كل الرسائل الخاصة بمحادثة معينة
 */
async function getMessagesByConversation(conversationId) {
  const [rows] = await db.query(
    `
    SELECT id, conversation_id, sender_username, recipient_username,
           ciphertext, iv, created_at
    FROM messages
    WHERE conversation_id = ?
    ORDER BY created_at ASC
    `,
    [conversationId]
  );

  return rows;
}

/**
 * جلب رسائل تخص مستخدم (سواء أرسل أو استقبل)
 */
async function getMessagesForUser(username) {
  const [rows] = await db.query(
    `
    SELECT id, conversation_id, sender_username, recipient_username,
           ciphertext, iv, created_at
    FROM messages
    WHERE sender_username = ? OR recipient_username = ?
    ORDER BY created_at ASC
    `,
    [username, username]
  );

  return rows;
}

export default {
  createMessage,
  getMessagesByConversation,
  getMessagesForUser,
};
