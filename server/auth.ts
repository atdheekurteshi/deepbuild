import type { Request, Response, NextFunction } from "express";
import type { app as adminAppNs } from "firebase-admin";
import { getAuth } from "firebase-admin/auth";

export interface AuthedRequest extends Request {
  uid?: string;
  isAnonymous?: boolean;
}

/**
 * Express middleware that requires a valid Firebase ID token in the
 * `Authorization: Bearer <token>` header. On success it sets `req.uid`
 * (and `req.isAnonymous` for guest sessions) so handlers never have to
 * trust a user id sent in the request body.
 */
export function requireAuth(getApp: () => adminAppNs.App | undefined) {
  return async (req: AuthedRequest, res: Response, next: NextFunction) => {
    const header = req.headers.authorization || "";
    const match = header.match(/^Bearer (.+)$/i);
    if (!match) {
      return res.status(401).json({ error: "Please sign in to continue." });
    }

    const app = getApp();
    if (!app) {
      console.error("Auth check failed: Firebase Admin is not initialized.");
      return res.status(503).json({ error: "Sign-in is temporarily unavailable. Please try again shortly." });
    }

    try {
      const decoded = await getAuth(app).verifyIdToken(match[1]);
      req.uid = decoded.uid;
      req.isAnonymous = decoded.firebase?.sign_in_provider === "anonymous";
      next();
    } catch (err: any) {
      console.warn("Rejected request with invalid ID token:", err?.code || err?.message);
      return res.status(401).json({ error: "Your session has expired. Please sign in again." });
    }
  };
}
