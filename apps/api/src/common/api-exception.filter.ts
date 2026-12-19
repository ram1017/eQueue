import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { ApiError } from '@equeue/contracts';
import type { Response } from 'express';

/** Codes for errors Nest or a library throws without one (validation, the auth guard, unknown routes). */
const CODE_BY_STATUS: Partial<Record<number, string>> = {
  400: 'VALIDATION_FAILED',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  429: 'RATE_LIMITED',
};

/**
 * Every error leaves the API as `ApiError`: `{ statusCode, code, message, …extra }`. Errors from `apiError()` pass
 * through; other HTTP errors get a code from their status; anything else is a bug: logged, answered as a plain 500
 * without details.
 */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const body = this.toBody(exception);
    response.status(body.statusCode).json(body);
  }

  private toBody(exception: unknown): ApiError {
    if (!(exception instanceof HttpException)) {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
      return { statusCode: 500, code: 'INTERNAL', message: 'Something went wrong' };
    }
    const statusCode = exception.getStatus();
    const raw = exception.getResponse();
    const fields = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
    const message = Array.isArray(fields.message)
      ? fields.message.join('; ')
      : typeof fields.message === 'string'
        ? fields.message
        : exception.message;
    if (typeof fields.code === 'string') return { ...fields, statusCode, code: fields.code, message };

    const code = CODE_BY_STATUS[statusCode] ?? (statusCode >= 500 ? 'INTERNAL' : 'ERROR');
    // Validation errors keep their per-field list so forms can point at the field.
    const errors = statusCode === HttpStatus.BAD_REQUEST && 'errors' in fields ? { errors: fields.errors } : {};
    return { statusCode, code, message, ...errors };
  }
}
