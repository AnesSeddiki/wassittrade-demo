import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { ApiError } from '@wassit/shared';
import type { Response } from 'express';
import { DomainError } from './domain-error';

/**
 * Every error leaves the API in ONE shape: { statusCode, code, message }.
 * - DomainError     → its own code and status (a business rule).
 * - HttpException   → Nest's errors, e.g. a DTO that failed validation.
 * - anything else   → 500, logged, and no internal detail sent to the client.
 */
@Catch()
export class DomainErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errors');

  catch(error: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const body = this.toApiError(error);
    if (body.statusCode >= 500) this.logger.error(error instanceof Error ? error.stack : String(error));
    res.status(body.statusCode).json(body);
  }

  private toApiError(error: unknown): ApiError {
    if (error instanceof DomainError) {
      return { statusCode: error.httpStatus, code: error.code, message: error.message };
    }
    if (error instanceof HttpException) {
      const status = error.getStatus();
      const response = error.getResponse() as string | { message?: string | string[] };
      const raw = typeof response === 'string' ? response : response.message;
      const message = Array.isArray(raw) ? raw.join('; ') : (raw ?? error.message);
      return { statusCode: status, code: status === 400 ? 'VALIDATION_FAILED' : 'HTTP_ERROR', message };
    }
    return { statusCode: 500, code: 'INTERNAL', message: 'Something went wrong on our side.' };
  }
}
