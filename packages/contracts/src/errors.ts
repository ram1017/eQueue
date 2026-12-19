import { z } from "zod";

/**
 * Body of every error the API answers with on purpose: `code` is stable (clients switch on it), `message` is for
 * people. Extra fields depend on the code, e.g. `retryAfterSec` with RATE_LIMITED, `triesLeft` with OTP_INVALID.
 */
export const ApiErrorSchema = z
  .object({
    statusCode: z.number().int(),
    code: z.string(),
    message: z.string(),
    retryAfterSec: z.number().int().nonnegative().optional(),
    triesLeft: z.number().int().nonnegative().optional(),
  })
  .loose();
export type ApiError = z.infer<typeof ApiErrorSchema>;
