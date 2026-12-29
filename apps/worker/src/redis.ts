/** Injection token of the worker's Redis connection (the live queue's Redis; only the reconcile job uses it). */
export const REDIS = Symbol('REDIS');
