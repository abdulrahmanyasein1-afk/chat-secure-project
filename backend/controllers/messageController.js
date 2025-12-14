// backend/controllers/messageController.js
import db from "../data/db.js";

// GET last 50 messages
export const getMessages = async (req, res) => {
  try {
    const [rows] = await db.query(
      `
      SELECT 
        id,
        sender_username AS sender,
        recipient_username AS recipient,
        ciphertext,
        iv,
        created_at
      FROM messages
      ORDER BY created_at ASC
      LIMIT 50
      `
    );

    res.json(rows);
  } catch (err) {
    console.error("❌ Error fetching messages:", err);
    res.status(500).json({ error: "Failed to load messages" });
  }
};

// ADD encrypted message to database
export const addMessage = async (req, res) => {
  try {
    const { sender, recipient, ciphertext, iv } = req.body;

    const [result] = await db.query(
      `
      INSERT INTO messages (sender_username, recipient_username, ciphertext, iv)
      VALUES (?, ?, ?, ?)
      `,
      [sender, recipient, ciphertext, iv]
    );

    res.json({
      id: result.insertId,
      sender,
      recipient,
      ciphertext,
      iv,
      created_at: new Date(),
    });
  } catch (err) {
    console.error("❌ Failed to save message:", err);
    res.status(500).json({ error: "Failed to save message" });
  }
};
