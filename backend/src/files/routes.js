import { listingInput } from "../lib/list-query.js";
import { paging, like } from "../lib/repository.js";
import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { join } from "node:path";
import { uploadFile, attachmentAccess, storageDirectory } from "./service.js";
import { ensure } from "../lib/errors.js";
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50_000_000, files: 1, fields: 0 },
});
export function fileRoutes(db, config) {
  const r = Router();
  r.get("/my-attachments", async (req, res) => {
    const q = listingInput({
        status: z.enum(["Clean", "Quarantined", "Rejected"]).optional(),
        kind: z.enum(["image", "document", "video", "other"]).optional(),
        sort: z.enum(["newest", "oldest", "name"]).default("newest"),
      }).parse(req.query),
      p = paging(q);
    const where =
      " FROM dbo.attachments WHERE owner_id=@userId AND original_name LIKE @search AND (@status IS NULL OR status=@status) AND (@from IS NULL OR created_at>=@from) AND (@to IS NULL OR created_at<@to) AND (@kind IS NULL OR (@kind='image' AND mime LIKE 'image/%') OR (@kind='video' AND mime LIKE 'video/%') OR (@kind='document' AND (mime='application/pdf' OR mime LIKE 'text/%' OR mime LIKE 'application/vnd.%')) OR (@kind='other' AND mime NOT LIKE 'image/%' AND mime NOT LIKE 'video/%' AND mime<>'application/pdf' AND mime NOT LIKE 'text/%' AND mime NOT LIKE 'application/vnd.%'))";
    const params = {
      ...p,
      userId: req.user.id,
      search: like(q.search),
      status: q.status ?? null,
      kind: q.kind ?? null,
      from: q.from ?? null,
      to: q.to ?? null,
    };
    const order = {
      newest: "created_at DESC,id DESC",
      oldest: "created_at,id",
      name: "original_name,id",
    }[q.sort];
    const result = await db.transaction(async (tx) => ({
      items: await db.rows(
        "SELECT id,original_name AS name,mime,byte_size AS size,status,target_type AS targetType,created_at AS createdAt" +
          where +
          " ORDER BY " +
          order +
          " OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
        params,
        tx,
      ),
      ...(await db.one("SELECT COUNT(*) AS total" + where, params, tx)),
    }));
    res
      .set("Cache-Control", "private, no-store")
      .json({ ...result, page: p.page, pageSize: p.pageSize });
  });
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
