// middlewares/auth.mjs

import { User } from "../models/user-model.mjs";
import { verifyAccess } from "../utils/jwt.mjs";
import { getCachedJson, setCachedJson, deleteCacheKey } from "../utils/cache.mjs";

const AUTH_USER_TTL_SEC = 60;

export async function invalidateAuthUserCache(userId) {
  if (userId) {
    await deleteCacheKey(`auth:user:${userId.toString()}`);
  }
}

export const requireAuth = async (req, res, next) => {
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) return res.status(401).json({ message: "Not authenticated" });

    const decoded = verifyAccess(token);

    const cacheKey = `auth:user:${decoded.id}`;
    let user = await getCachedJson(cacheKey);
    if (!user) {
      user = await User.findById(decoded.id)
        .select("_id name email picture role tokenVersion")
        .lean();
      if (!user) return res.status(401).json({ message: "User not found" });
      await setCachedJson(cacheKey, user, AUTH_USER_TTL_SEC);
    }

    if (decoded.tv !== user.tokenVersion) {
      return res.status(401).json({ message: "Token revoked" });
    }

    req.user = user;
    next();
  } catch {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
};

export const requireRole = (role) => (req, res, next) => {
  if (!req.user || req.user.role !== role) {
    return res.status(403).json({ message: "Forbidden" });
  }
  next();
};
