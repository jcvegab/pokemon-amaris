import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { envSchema, type EnvVars } from '../../src/config/env.schema';
import { configureHttpPolicy } from '../../src/config/http-policy';

const apiHost = 'api.example.test';
const renderHost = 'api.render.example.test';
const productionOrigin = 'https://app.example.test';
const previewOrigin = 'https://app-git-demo-example-team.preview.example.test';
const baseEnv = {
  DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
  POKEAPI_BASE_URL: 'https://catalog.example.test/api/v2',
};
const renderEnv = {
  ...baseEnv,
  NODE_ENV: 'production',
  RENDER: 'true',
  RENDER_EXTERNAL_HOSTNAME: renderHost,
  ALLOWED_HOSTS: apiHost,
  CORS_ORIGIN_MAIN: productionOrigin,
  CORS_ORIGIN_REGEX: String.raw`^https://.*-example-team\.preview\.example\.test$`,
};

@Controller()
class HealthProbeController {
  @Get('health')
  health(): { status: string } {
    return { status: 'ok' };
  }
}

describe('Deployment HTTP policy', () => {
  let app: NestExpressApplication;

  async function startApp(env: Record<string, string>): Promise<void> {
    const module = await Test.createTestingModule({
      controllers: [HealthProbeController],
    }).compile();
    app = module.createNestApplication<NestExpressApplication>({ logger: false });
    const config = new ConfigService<EnvVars, true>(envSchema.parse(env));
    configureHttpPolicy(app, config);
    await app.listen(0, '127.0.0.1');
  }

  function preflight(host: string, origin: string) {
    return request(app.getHttpServer())
      .options('/pokemon')
      .set('Host', host)
      .set('Origin', origin)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type');
  }

  afterEach(async () => {
    if (app) await app.close();
  });

  it.each([productionOrigin, previewOrigin])('allows a preflight from %s', async (origin) => {
    await startApp(renderEnv);
    await preflight(apiHost, origin)
      .expect(204)
      .expect('Access-Control-Allow-Origin', origin)
      .expect('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
      .expect('Access-Control-Allow-Headers', 'Content-Type');
  });

  it.each(['https://unrelated.example', `${previewOrigin}.example`, 'http://localhost:5173'])(
    'omits CORS headers for %s on Render',
    async (origin) => {
      await startApp(renderEnv);
      const response = await preflight(apiHost, origin);
      expect(response.headers['access-control-allow-origin']).toBeUndefined();
    },
  );

  it('rejects an unknown Host even if X-Forwarded-Host is on the allowlist', async () => {
    await startApp(renderEnv);
    await preflight('unrelated.example', productionOrigin)
      .set('X-Forwarded-Host', apiHost)
      .expect(400);
  });

  it.each([apiHost, renderHost, '127.0.0.1:3000'])('allows health probes for %s', async (host) => {
    await startApp(renderEnv);
    const response = await request(app.getHttpServer())
      .get('/health')
      .set('Host', host)
      .expect(200);
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('keeps the local policy for Docker Compose with NODE_ENV=production', async () => {
    await startApp({ ...baseEnv, NODE_ENV: 'production' });
    await preflight('localhost:3000', 'http://localhost:5173')
      .expect(204)
      .expect('Access-Control-Allow-Origin', 'http://localhost:5173');
  });

  it('requires the host and origin settings on Render', () => {
    const missing = envSchema.safeParse({ ...baseEnv, RENDER: 'true' });
    expect(missing.error?.issues.map((issue) => issue.path[0])).toEqual(
      expect.arrayContaining(['ALLOWED_HOSTS', 'CORS_ORIGIN_MAIN', 'CORS_ORIGIN_REGEX']),
    );
  });

  it('rejects malformed CORS settings on Render', () => {
    const invalid = envSchema.safeParse({
      ...renderEnv,
      CORS_ORIGIN_MAIN: `${productionOrigin}/path`,
      CORS_ORIGIN_REGEX: '[',
    });
    expect(invalid.error?.issues.map((issue) => issue.path[0])).toEqual(
      expect.arrayContaining(['CORS_ORIGIN_MAIN', 'CORS_ORIGIN_REGEX']),
    );
  });
});
