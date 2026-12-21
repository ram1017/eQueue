/** Injection token of the worker's `DbHandle` (one small pool per process: Lambda containers open few connections). */
export const DB_HANDLE = Symbol('DB_HANDLE');

/** Connections per worker process. Lambda runs many containers at once; each keeps this many. */
export const WORKER_POOL_SIZE = 2;
