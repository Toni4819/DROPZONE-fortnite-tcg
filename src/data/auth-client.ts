import { createAuthClient } from 'better-auth/react';
import type { MessageKey, Translate } from '../i18n';

// L'API d'authentification est servie par le même domaine que le frontend.
export const authClient = createAuthClient();

const AUTH_ERRORS: Record<string, MessageKey> = {
  INVALID_EMAIL_OR_PASSWORD: 'auth.err.credentials',
  INVALID_PASSWORD: 'auth.err.password',
  USER_ALREADY_EXISTS: 'auth.err.emailTaken',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'auth.err.emailTaken',
  PASSWORD_TOO_SHORT: 'auth.err.passwordShort',
  PASSWORD_TOO_LONG: 'auth.err.passwordLong',
  INVALID_EMAIL: 'auth.err.email',
  INVALID_USERNAME: 'auth.err.username',
  USERNAME_TAKEN: 'auth.err.usernameTaken',
  REFERRAL_INVALID: 'auth.err.referral',
  SESSION_EXPIRED: 'auth.err.sessionExpired',
  TOO_MANY_REQUESTS: 'auth.err.tooMany',
};

/** Message d'erreur Better Auth traduit (code connu) ou message brut. */
export function authErrorMessage(t: Translate, error: { code?: string; message?: string; status?: number } | null | undefined): string {
  const key = error?.code ? AUTH_ERRORS[error.code] : undefined;
  if (key) return t(key);
  if (error?.status === 429) return t('auth.err.tooMany');
  return error?.message || t('error.generic');
}
