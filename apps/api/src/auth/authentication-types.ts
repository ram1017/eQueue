import type { User } from '@equeue/db';

/**
 * Tells @nestjs/authentication our user type once: `@CurrentUser()`, `AuthenticationContext` and the session
 * provider follow it. `sessionExtra` is what the session store reads along with a session (the user, joined).
 */
declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: User;
    sessionExtra: { user: User | null };
  }
}
