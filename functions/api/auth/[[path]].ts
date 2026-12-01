import { createAuth, type Env } from '../../_shared/auth';

export const onRequest: PagesFunction<Env> = (context) => {
  const auth = createAuth(context.env, context.request);
  return auth.handler(context.request);
};
