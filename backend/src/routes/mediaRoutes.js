import { Router } from "express";
import { getMediaEntry } from "../utils/storeCache.js";

const router = Router();

async function sendMedia(req, res, key) {
  try {
    const entry = await getMediaEntry(key);
    if (!entry) return res.status(404).end();

    const etag = `"${entry.etag}"`;
    if (req.headers["if-none-match"] === etag) {
      return res.status(304).end();
    }

    res.set({
      "Content-Type": entry.mimeType,
      "Content-Length": String(entry.buffer.length),
      "ETag": etag,
      "Cache-Control": req.query.v
        ? "public, max-age=31536000, immutable"
        : "public, max-age=3600",
    });
    return res.send(entry.buffer);
  } catch {
    return res.status(404).end();
  }
}

router.get("/product/:id", (req, res) => sendMedia(req, res, `product/${req.params.id}`));
router.get("/product/:id/gallery/:idx", (req, res) =>
  sendMedia(req, res, `product/${req.params.id}/gallery/${req.params.idx}`)
);
router.get("/category/:id", (req, res) => sendMedia(req, res, `category/${req.params.id}`));
router.get("/banner/:id", (req, res) => sendMedia(req, res, `banner/${req.params.id}`));
router.get("/settings/:field", (req, res) => sendMedia(req, res, `settings/${req.params.field}`));

export default router;
