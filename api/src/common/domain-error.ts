/**
 * A business rule said no. The service throws it with a stable `code` the
 * web app can react to (e.g. INVALID_PHONE → highlight the phone field);
 * DomainErrorFilter turns it into the HTTP answer. The service itself never
 * talks HTTP, so it can be reused from a queue worker or a CLI.
 */
export class DomainError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly httpStatus: number,
  ) {
    super(message);
  }
}

export const notFound = (code: string, message: string) => new DomainError(code, message, 404);
export const invalid = (code: string, message: string) => new DomainError(code, message, 400);
export const conflict = (code: string, message: string) => new DomainError(code, message, 409);
export const unprocessable = (code: string, message: string) => new DomainError(code, message, 422);
export const tooMany = (code: string, message: string) => new DomainError(code, message, 429);
