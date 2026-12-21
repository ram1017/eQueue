import { type ApiError, ApiErrorSchema } from "@equeue/contracts";

/** A failed API call. `code` is the API's stable error code (`OTP_INVALID`, `RATE_LIMITED`…), or `NETWORK`. */
export class ApiRequestError extends Error {
  readonly status: number;
  readonly body: ApiError;

  constructor(status: number, body: ApiError) {
    super(body.message);
    this.name = "ApiRequestError";
    this.status = status;
    this.body = body;
  }

  get code(): string {
    return this.body.code;
  }
}

/** Reads an error response into an `ApiRequestError`, whatever the body looks like. */
export async function toApiError(response: Response): Promise<ApiRequestError> {
  const parsed = ApiErrorSchema.safeParse(await response.json().catch(() => null));
  const body: ApiError = parsed.success
    ? parsed.data
    : { statusCode: response.status, code: "ERROR", message: "Something went wrong. Try again." };
  return new ApiRequestError(response.status, body);
}

/** What a network failure (API down, offline) looks like to callers. */
export function networkError(): ApiRequestError {
  return new ApiRequestError(0, { statusCode: 0, code: "NETWORK", message: "Can't reach eQueue. Check your connection." });
}

/**
 * A join the rules refuse (queue not open, group too big, already in it). `message` is for the visitor;
 * `bookingId` is set when they are already in this queue, so the screen can open their tracker instead.
 */
export class JoinRefused extends Error {
  readonly bookingId: string | null;

  constructor(message: string, bookingId: string | null = null) {
    super(message);
    this.name = "JoinRefused";
    this.bookingId = bookingId;
  }
}
