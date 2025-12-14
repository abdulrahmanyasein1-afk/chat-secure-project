import jwt from "jsonwebtoken";
import dotenv from "dotenv";
dotenv.config();

export const protect = (req, res, next) => {
  const authHeader = req.headers.authorization;

  // تحقق من وجود التوكن
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Unauthorized: No token provided" });
  }

  const token = authHeader.split(" ")[1];

  try {
    // فك التوكن
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded; // حفظ بيانات المستخدم داخل الريكوست
    next();
  } catch (error) {
    return res.status(403).json({ message: "Invalid or expired token" });
  }
};
