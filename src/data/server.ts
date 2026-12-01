import { translate } from '../i18n';
import { getSettings } from './settings';

// Client des routes /api/* (même origine, cookie de session Better Auth).
export class ServerError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const language = getSettings().language;
  const headers: Record<string, string> = { Accept: 'application/json', 'Accept-Language': language };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? 'GET',
      credentials: 'include',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ServerError(translate(language, 'error.network'), 0);
  }
  let payload: unknown = null;
  try { payload = await response.json(); } catch { /* Réponse sans JSON (ex. page d'erreur). */ }
  if (!response.ok) {
    const body = payload && typeof payload === 'object' ? payload as { error?: unknown; code?: unknown } : {};
    throw new ServerError(
      typeof body.error === 'string' ? body.error : translate(language, 'error.generic'),
      response.status,
      typeof body.code === 'string' ? body.code : undefined,
    );
  }
  return payload as T;
}

export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}
