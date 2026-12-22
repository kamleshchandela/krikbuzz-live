import 'reflect-metadata';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fastifyCors from '@fastify/cors';
import fastifyHelmet from '@fastify/helmet';
import fastifyStatic from '@fastify/static';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from './app.module.js';
import { loadEnv } from './config/env.js';
import { WsHubService } from './modules/realtime/ws-hub.service.js';

export async function createConfiguredApp(): Promise<NestFastifyApplication> {
  const env = loadEnv();

  const adapter = new FastifyAdapter({
    bodyLimit: 10 * 1024, // 10 KB limit per Section 13
    trustProxy: true,
  });

  const app = await NestFactory.create<NestFastifyApplication>(AppModule, adapter, {
    logger: env.NODE_ENV === 'test' ? ['error', 'warn'] : ['log', 'error', 'warn'],
  });

  app.setGlobalPrefix('api');

  const fastify = app.getHttpAdapter().getInstance();

  await app.register(fastifyHelmet as unknown as Parameters<typeof app.register>[0], {
    hsts: false,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'blob:'],
        mediaSrc: ["'self'"],
        connectSrc: ["'self'", 'ws:', 'wss:'],
        manifestSrc: ["'self'"],
        workerSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: null,
      },
    },
  });

  await app.register(fastifyCors as unknown as Parameters<typeof app.register>[0], {
    origin: env.NODE_ENV === 'development' ? ['http://localhost:5173', 'http://127.0.0.1:5173'] : false,
    credentials: true,
  });

  // Serve built web SPA in production when apps/web/dist exists
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const candidateWebDist = [
    path.resolve(currentDir, '../../web/dist'),
    path.resolve(currentDir, '../../../web/dist'),
  ].find((dir) => fs.existsSync(path.join(dir, 'index.html')));

  if (candidateWebDist) {
    await app.register(fastifyStatic as unknown as Parameters<typeof app.register>[0], {
      root: candidateWebDist,
      prefix: '/',
      wildcard: false,
    });
  }

  // Attach WebSocket hub to Fastify's underlying HTTP server
  const wsHub = app.get(WsHubService);
  wsHub.attachToHttpServer(fastify.server);

  return app;
}

async function bootstrap(): Promise<void> {
  const env = loadEnv();
  const app = await createConfiguredApp();
  await app.listen(env.PORT, '0.0.0.0');
  console.log(`Krikbuzz Live listening on port ${env.PORT}`);
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  bootstrap().catch((err) => {
    console.error('Failed to start Krikbuzz Live API:', err);
    process.exit(1);
  });
}
