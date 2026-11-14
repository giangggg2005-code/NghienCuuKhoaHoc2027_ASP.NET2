import { ZodError } from "zod";
export function sendProblem(req, res, status, title, code) {
  return res.status(status).type("application/problem+json").json({
    type: "about:blank",
    title,
    status,
    code,
    message: title,
    traceId: res.locals.traceId,
  });
}
export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error.safe)
    return sendProblem(req, res, error.status, error.message, error.code);
  if (error instanceof ZodError)
    return sendProblem(
      req,
      res,
      422,
      "Thông tin chưa hợp lệ. Kiểm tra các trường đã nhập.",
      "VALIDATION",
    );
  if (error.type === "entity.parse.failed")
    return sendProblem(req, res, 400, "Invalid JSON");
  if (error.type === "entity.too.large")
    return sendProblem(req, res, 413, "Request body too large");
  if (typeof error.code === "string" && error.code.startsWith("LIMIT_"))
    return sendProblem(
      req,
      res,
      error.code === "LIMIT_FILE_SIZE" ? 413 : 422,
      "Tệp tải lên không hợp lệ.",
      "FILE_INVALID",
    );
  if (error.status === 415)
    return sendProblem(req, res, 415, "Unsupported media type");
  if (
    [2601, 2627].includes(error.number) ||
    [2601, 2627].includes(error.originalError?.info?.number)
  )
    return sendProblem(
      req,
      res,
      409,
      "Dữ liệu đã tồn tại hoặc vừa thay đổi.",
      "CONFLICT",
    );
  console.error(
    JSON.stringify({
      event: "request_failed",
      traceId: res.locals.traceId,
      code: typeof error.code === "string" ? error.code : "INTERNAL",
    }),
  );
  return sendProblem(req, res, 500, "Internal Server Error");
}
