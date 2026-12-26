export class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
    this.safe = true;
  }
}
export function ensure(condition, status, code, message) {
  if (!condition) throw new AppError(status, code, message);
}
