/** One message from a queue: its id (to report failures) and its body. */
export interface QueueRecord {
  id: string;
  body: string;
}

/** Ids of the records that failed: SQS delivers them again, and after 5 tries moves them to the dead-letter queue. */
export interface BatchResult {
  failedIds: string[];
}

/** Parses a message body against a job schema; `null` when it is not JSON or not that job. */
export function parseJob<T>(body: string, schema: { safeParse(value: unknown): { success: true; data: T } | { success: false } }): T | null {
  try {
    const result = schema.safeParse(JSON.parse(body));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

/** The Postgres error code and constraint when there is one (Drizzle wraps the driver's error in `cause`). */
export function describe(error: unknown): string {
  for (let current = error; typeof current === 'object' && current !== null; ) {
    const { code, constraint } = current as { code?: unknown; constraint?: unknown };
    if (typeof code === 'string') return `${code}${typeof constraint === 'string' ? ` ${constraint}` : ''}`;
    current = (current as { cause?: unknown }).cause;
  }
  return error instanceof Error ? error.message : 'unknown error';
}
