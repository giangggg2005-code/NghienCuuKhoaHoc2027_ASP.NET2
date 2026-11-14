import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { join } from "node:path";
import { uploadFile, attachmentAccess, storageDirectory } from "./service.js";
import { ensure } from "../lib/errors.js";
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 1, fields: 0 },
});
export function fileRoutes(db, config) {
  const r = Router();
  r.post("/attachments", upload.single("file"), async (req, res) =>
    res.status(201).json(await uploadFile(db, config, req.user, req.file)),
  );
  r.get("/attachments/:id", async (req, res) => {
    const row = await attachmentAccess(
      db,
      req.user,
      z.uuid().parse(req.params.id),
    );
    const { storageName, ownerId, targetId, ...safe } = row;
    res.json(safe);
  });
  r.get("/attachments/:id/download", async (req, res) => {
    const row = await attachmentAccess(
      db,
      req.user,
      z.uuid().parse(req.params.id),
    );
    ensure(
      row.status === "Clean",
      409,
      "FILE_QUARANTINED",
      "Tệp chưa được phép tải.",
    );
    res
      .set("X-Content-Type-Options", "nosniff")
      .set("Cache-Control", "private, no-store")
      .set("Content-Security-Policy", "sandbox; default-src 'none'");
    if (req.query.inline === "1" && row.mime.startsWith("image/"))
      res
        .type(row.mime)
        .sendFile(join(storageDirectory(config), row.storageName));
    else
      res.download(join(storageDirectory(config), row.storageName), row.name);
  });
  return r;
}
