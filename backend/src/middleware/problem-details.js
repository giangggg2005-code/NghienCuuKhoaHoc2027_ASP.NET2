export function sendProblem(req, res, status, title) {
  return res.status(status).type("application/problem+json").json({
    type: "about:blank",
    title,
    status,
    traceId: res.locals.traceId
  });
}

// Never expose parser messages, submitted values or exception stacks to clients.
export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error.type === "entity.parse.failed") return sendProblem(req, res, 400, "Invalid JSON");
  if (error.type === "entity.too.large") return sendProblem(req, res, 413, "Request body too large");
  if (error.status === 415) return sendProblem(req, res, 415, "Unsupported media type");
  return sendProblem(req, res, 500, "Internal Server Error");
}
