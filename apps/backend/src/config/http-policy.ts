import type { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import type { EnvVars } from './env.schema';

export function configureHttpPolicy(
  app: NestExpressApplication,
  config: ConfigService<EnvVars, true>,
): void {
  const onRender = config.get('RENDER', { infer: true });
  const mainOrigin = config.get('CORS_ORIGIN_MAIN', { infer: true });
  const previewOrigin = config.get('CORS_ORIGIN_REGEX', { infer: true });
  const localOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173'];

  if (onRender) {
    const allowedHosts = new Set(config.get('ALLOWED_HOSTS', { infer: true }));
    const renderHost = config.get('RENDER_EXTERNAL_HOSTNAME', { infer: true });
    if (renderHost) allowedHosts.add(renderHost);

    app.use((request: Request, response: Response, next: NextFunction) => {
      const host = request.headers.host?.toLowerCase().match(/^([a-z0-9.-]+)(?::\d+)?$/)?.[1];
      const isContainerHealthCheck =
        host === '127.0.0.1' &&
        request.socket.remoteAddress === '127.0.0.1' &&
        request.method === 'GET' &&
        request.path === '/health';

      if (isContainerHealthCheck || (host && allowedHosts.has(host))) {
        next();
        return;
      }
      response.sendStatus(400);
    });
  }

  app.enableCors({
    origin: (origin, callback) => {
      if (!origin || URL.parse(origin)?.origin !== origin) {
        callback(null, false);
        return;
      }
      const allowed = onRender
        ? origin === mainOrigin || previewOrigin?.test(origin) === true
        : localOrigins.includes(origin);
      callback(null, allowed);
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type'],
    credentials: false,
  });
}
