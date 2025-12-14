// backend/models/userKeyModel.js
import db from "../data/db.js";

/**
 * تخزين أو تحديث المفتاح العام للمستخدم
 * إذا كان المستخدم لديه مفتاح محفوظ → نعمل UPDATE
 * وإذا كان جديد → INSERT
 */
async function upsertUserKey({ username, publicKeyBase64 }) {
  // هل يوجد مفتاح سابق؟
  const [rows] = await db.query(
    `SELECT id FROM user_keys WHERE username = ?`,
    [username]
  );

  if (rows.length > 0) {
    // يوجد مفتاح سابق → تحديثه
    await db.query(
      `UPDATE user_keys
       SET public_key = ?, created_at = NOW()
       WHERE username = ?`,
      [publicKeyBase64, username]
    );

    return { updated: true };
  } else {
    // مستخدم جديد → حفظ المفتاح
    const [res] = await db.query(
      `INSERT INTO user_keys (username, public_key)
       VALUES (?, ?)`,
      [username, publicKeyBase64]
    );

    return { insertedId: res.insertId };
  }
}

/**
 * الحصول على المفتاح العام للمستخدم (لطرف آخر يريد إرسال رسالة مشفرة)
 */
async function getPublicKeyByUsername(username) {
  const [rows] = await db.query(
    `SELECT public_key
     FROM user_keys
     WHERE username = ?
     LIMIT 1`,
    [username]
  );

  if (rows.length === 0) return null;

  return rows[0].public_key;
}

export default {
  upsertUserKey,
  getPublicKeyByUsername,
};
