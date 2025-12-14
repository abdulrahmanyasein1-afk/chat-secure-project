// backend/models/userModel.js
import db from "../data/db.js";

class User {
  constructor({ id, username, email, passwordHash, createdAt }) {
    this.id = id;
    this.username = username;
    this.email = email;
    this.passwordHash = passwordHash;
    this.createdAt = createdAt;
  }

  /**
   * إنشاء مستخدم جديد في قاعدة البيانات
   * IMPORTANT: passwordHash هنا لازم يكون جاهز (مُهَش)
   * لا ترسل الباسورد العادي لهذا الميثود
   */
  static async create({ username, email = null, passwordHash }) {
    const [result] = await db.query(
      `
      INSERT INTO users (username, email, password_hash)
      VALUES (?, ?, ?)
      `,
      [username, email, passwordHash]
    );

    const id = result.insertId;

    return new User({
      id,
      username,
      email,
      passwordHash,
      createdAt: new Date(),
    });
  }

  /**
   * البحث عن مستخدم عن طريق الـ username
   */
  static async findByUsername(username) {
    const [rows] = await db.query(
      `
      SELECT id, username, email, password_hash, created_at
      FROM users
      WHERE username = ?
      `,
      [username]
    );

    if (rows.length === 0) return null;

    const row = rows[0];
    return new User({
      id: row.id,
      username: row.username,
      email: row.email,
      passwordHash: row.password_hash,
      createdAt: row.created_at,
    });
  }

  /**
   * البحث عن مستخدم عن طريق الـ id (مفيد للتوكن وغيره)
   */
  static async findById(id) {
    const [rows] = await db.query(
      `
      SELECT id, username, email, password_hash, created_at
      FROM users
      WHERE id = ?
      `,
      [id]
    );

    if (rows.length === 0) return null;

    const row = rows[0];
    return new User({
      id: row.id,
      username: row.username,
      email: row.email,
      passwordHash: row.password_hash,
      createdAt: row.created_at,
    });
  }
}

export default User;
