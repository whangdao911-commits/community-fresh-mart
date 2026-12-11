import { handle } from 'hono/cloudflare-pages';
import { app } from '../../apps/api/src/index';

export const onRequest = handle(app);
