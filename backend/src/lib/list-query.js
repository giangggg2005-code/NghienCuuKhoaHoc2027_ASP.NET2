import { z } from "zod";
export function listingInput(fields = {}) {
  return z
    .object({
      search: z.string().trim().max(160).optional(),
      from: z.iso.datetime({ offset: true }).optional(),
      to: z.iso.datetime({ offset: true }).optional(),
      page: z.coerce.number().int().min(1).default(1),
      pageSize: z.coerce.number().int().min(1).max(100).default(20),
      ...fields,
    })
    .strict()
    .refine((q) => !q.from || !q.to || Date.parse(q.from) < Date.parse(q.to), {
      message: "Khoảng ngày không hợp lệ.",
      path: ["to"],
    });
}
