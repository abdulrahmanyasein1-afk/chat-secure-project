// backend/controllers/authController.js
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import User from "../models/userModel.js";

const JWT_SECRET = process.env.JWT_SECRET || "dev_fallback_secret";
const SALT_ROUNDS = parseInt(process.env.SALT_ROUNDS || "12", 10);

// ✅ تسجيل مستخدم جديد (باستخدام MySQL)
export const registerUser = async (req, res) => {
  try {
    const { username, password, email } = req.body;

    if (!username || !password) {
      return res
        .status(400)
        .json({ message: "Username and password are required" });
    }

    // هل المستخدم موجود بالفعل؟
    const existing = await User.findByUsername(username);
    if (existing) {
      return res.status(400).json({ message: "User already exists" });
    }

    // 🔐 هاش للباسورد قبل التخزين في قاعدة البيانات
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    // إنشاء مستخدم جديد في جدول users
    const newUser = await User.create({
      username,
      email: email || null,
      passwordHash,
    });

    // إنشاء توكن JWT
    const token = jwt.sign(
      { userId: newUser.id, username: newUser.username },
      JWT_SECRET,
      { expiresIn: "2h" }
    );

    res.status(201).json({
      message: "User registered successfully",
      user: {
        id: newUser.id,
        username: newUser.username,
        email: newUser.email,
      },
      token,
    });
  } catch (err) {
    console.error("❌ Register error:", err);
    res.status(500).json({ message: "Server error" });
  }
};

// ✅ تسجيل الدخول (باستخدام MySQL)
export const loginUser = async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res
        .status(400)
        .json({ message: "Username and password are required" });
    }

    // البحث عن المستخدم في قاعدة البيانات
    const user = await User.findByUsername(username);
    if (!user) {
      return res.status(400).json({ message: "User not found" });
    }

    // مقارنة الباسورد المدخَل مع الهاش المخزون
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    // إنشاء توكن JWT
    const token = jwt.sign(
      { userId: user.id, username: user.username },
      JWT_SECRET,
      { expiresIn: "2h" }
    );

    res.json({
      message: "Login successful",
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
      },
      token,
    });
  } catch (err) {
    console.error("❌ Login error:", err);
    res.status(500).json({ message: "Server error" });
  }
};

// ✅ ميدل وير للتحقق من التوكن (JWT)
export const verifyToken = (req, res, next) => {
  try {
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1];

    if (!token) {
      return res
        .status(403)
        .json({ message: "Access denied, token missing" });
    }

    jwt.verify(token, JWT_SECRET, (err, payload) => {
      if (err) return res.status(403).json({ message: "Invalid token" });
      // payload يحتوي userId, username
      req.user = payload;
      next();
    });
  } catch (err) {
    console.error("❌ Token verification error:", err);
    res.status(500).json({ message: "Server error" });
  }
};
