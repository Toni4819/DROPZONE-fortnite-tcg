import { createAuthClient } from 'better-auth/react';

// L'API d'authentification est servie par le même domaine que le frontend.
export const authClient = createAuthClient();
