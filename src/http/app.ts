import path from 'node:path';
import express, { Express } from 'express';
import helmet from 'helmet';
import { Services } from '../container';
import { TokenService } from '../services/authService';
import { errorHandler, notFoundHandler } from './middleware';
import { buildRoutes } from './routes';

export function createApp(services: Services, tokens: TokenService): Express {
  const app = express();
  // 'upgrade-insecure-requests' is switched off so the app also works over plain http://localhost
  app.use(helmet({ contentSecurityPolicy: { directives: { 'upgrade-insecure-requests': null } } }));
  app.use(express.json({ limit: '100kb' }));
  app.use(express.static(path.join(__dirname, '..', '..', 'public'))); // the web frontend
  app.use(buildRoutes(services, tokens));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
