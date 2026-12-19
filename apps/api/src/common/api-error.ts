import { HttpException, HttpStatus } from '@nestjs/common';
import type { ApiError } from '@equeue/contracts';

/**
 * An error with a stable `code` (contract `ApiError`). Throw it from services:
 * `throw apiError(HttpStatus.CONFLICT, 'EVENT_CLOSED', 'This event has finished')`.
 */
export function apiError(
  status: HttpStatus,
  code: string,
  message: string,
  extra: Omit<ApiError, 'statusCode' | 'code' | 'message'> = {},
): HttpException {
  const body: ApiError = { statusCode: status, code, message, ...extra };
  return new HttpException(body, status);
}
