import crypto from "crypto";
import jwt from "jsonwebtoken";
import { Merchant } from "../modules/merchants/merchant.model.js";

function timingSafeEqualStr(a, b) {
  if (!a || !b) return false;
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function requireAdmin(req, res, next) {
  const adminKey = req.header("x-admin-key");
  if (adminKey) {
    if (
      process.env.ADMIN_API_KEY &&
      timingSafeEqualStr(adminKey, process.env.ADMIN_API_KEY)
    ) {
      req.admin = { _id: null, email: "system-admin-key", role: "ADMIN" };
      return next();
    }
    return res.status(403).json({ error: "Forbidden: Invalid admin key" });
  }

  const token =
    req.cookies?.token ||
    (req.header("authorization")?.startsWith("Bearer ")
      ? req.header("authorization").slice(7)
      : null);

  if (!token) {
    return res
      .status(401)
      .json({ error: "Unauthorized: Admin authentication required" });
  }

  try {
    const secret = process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET;
    const payload = jwt.verify(token, secret);
    const admin = await Merchant.findById(
      payload.sub || payload.merchantId || payload.id,
    ).select("_id name email role status");

    if (!admin || admin.status !== "ACTIVE" || admin.role !== "ADMIN") {
      return res
        .status(403)
        .json({ error: "Forbidden: Admin privileges required" });
    }

    req.admin = admin;
    return next();
  } catch {
    return res
      .status(401)
      .json({ error: "Unauthorized: Invalid or expired admin token" });
  }
}
