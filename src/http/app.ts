import express, { Express } from 'express';
import helmet from 'helmet';
import { Services } from '../container';
import { TokenService } from '../services/authService';
import { errorHandler, notFoundHandler } from './middleware';
import { buildRoutes } from './routes';

export function createApp(services: Services, tokens: TokenService): Express {
  const app = express();
  app.use(helmet());
  app.use(express.json({ limit: '100kb' }));
  app.use(buildRoutes(services, tokens));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
