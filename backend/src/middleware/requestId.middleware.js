import crypto from "node:crypto";

export function requestIdMiddleware(req, res, next) {
  const incoming = req.header("x-request-id");
  const requestId =
    incoming && incoming.length <= 128 ? incoming : crypto.randomUUID();

  req.id = requestId;
  res.setHeader("x-request-id", requestId);
  return next();
}
