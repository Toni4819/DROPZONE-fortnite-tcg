import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { USERNAME_PATTERN } from '../../src/data/economy';
import { message, requestLanguage, type MessageKey } from './messages';
import { deleteUserData, ensureProfile } from './player-state';

export interface Env {
  DB: D1Database;
  BETTER_AUTH_SECRET: string;
}

export function createAuth(env: Env, request: Request) {
  const origin = new URL(request.url).origin;
  const lang = requestLanguage(request);
  const reject = (key: MessageKey) => APIError.fromStatus('BAD_REQUEST', { message: message(lang, key), code: key.toUpperCase() });

  return betterAuth({
    database: env.DB,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: origin,
    trustedOrigins: [origin, 'http://localhost:5173', 'http://127.0.0.1:5173'],
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: true,
    },
    user: {
      // Pas de fournisseur d'e-mails : l'adresse (non vérifiée) est modifiée directement.
      changeEmail: { enabled: true, updateEmailWithoutVerification: true },
      deleteUser: {
        enabled: true,
        // Nettoyage explicite des données de jeu (en plus des ON DELETE CASCADE).
        beforeDelete: async (user) => { await deleteUserData(env, user.id); },
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const username = String(user.name ?? '').trim();
            if (!USERNAME_PATTERN.test(username)) throw reject('invalid_username');
            const taken = await env.DB.prepare('SELECT 1 FROM player_profiles WHERE username = ?').bind(username).first();
            if (taken) throw reject('username_taken');
            return { data: { ...user, name: username } };
          },
          after: async (user) => {
            try { await ensureProfile(env, user); } catch (error) { console.error('Création du profil après inscription:', error); }
          },
        },
      },
    },
    advanced: {
      // Identifiants de compte au format UUID (le pseudo est modifiable, l'UUID ne change jamais).
      // Fonction explicite : le mode 'uuid' de Better Auth suppose une génération côté base, que D1 ne fait pas.
      database: { generateId: () => crypto.randomUUID() },
      ipAddress: {
        ipAddressHeaders: ['cf-connecting-ip'],
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
  });
}

export async function getAuthenticatedUser(request: Request, env: Env) {
  const auth = createAuth(env, request);
  const session = await auth.api.getSession({ headers: request.headers });
  return session?.user ?? null;
}

export function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

/** Réponse d'erreur traduite selon la langue de la requête : `{ error, code }`. */
export function fail(request: Request, key: MessageKey, status: number): Response {
  return json({ error: message(requestLanguage(request), key), code: key }, status);
}

export async function readJson<T>(request: Request): Promise<T | null> {
  try {
    return await request.json() as T;
  } catch {
    return null;
  }
}

export function today(): string {
  return new Date().toISOString().slice(0, 10);
}
