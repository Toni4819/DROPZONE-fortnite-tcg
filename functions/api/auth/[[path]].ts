import { createAuth, type Env } from '../../_shared/auth';

export const onRequest = (context: { request: Request; env: Env }) => {
  const auth = createAuth(context.env, context.request);
  return auth.handler(context.request);
};
