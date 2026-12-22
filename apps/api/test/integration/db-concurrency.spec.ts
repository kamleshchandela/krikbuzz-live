import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import request from 'supertest';
import { resetEnvCache } from '../../src/config/env.js';
import { runMigrations } from '../../src/database/migrate.js';
import { runSeed } from '../../src/database/seed.js';
import { createConfiguredApp } from '../../src/main.js';

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)('Integration Tests: Concurrency, Lock Race, Restart Recovery', () => {
  let app: NestFastifyApplication;
  let baseUrl: string;
  let fanToken = '';
  let adminToken = '';

  beforeAll(async () => {
    process.env.DISABLE_SIMULATOR = 'true';
    process.env.AUTH_RATE_LIMIT_MAX = '1000';
    process.env.JWT_SECRET =
      process.env.JWT_SECRET || 'integration-test-jwt-secret-32-bytes';
    process.env.ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@krikbuzz.live';
    process.env.ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'AdminPassword123!';
    resetEnvCache();

    await runMigrations(process.env.DATABASE_URL!);
    await runSeed();

    app = await createConfiguredApp();
    await app.listen(0, '127.0.0.1');
    const addr = app.getHttpServer().address();
    const port = typeof addr === 'object' && addr ? addr.port : 3000;
    baseUrl = `http://127.0.0.1:${port}`;

    const signup = await request(baseUrl).post('/api/auth/signup').send({
      email: `race-${Date.now()}@example.com`,
      password: 'Password123!',
      name: 'Race Fan',
    });
    fanToken = signup.body.token;

    const adminLogin = await request(baseUrl).post('/api/auth/login').send({
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD,
    });
    adminToken = adminLogin.body.token;
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('prevents duplicate predictions under concurrent requests', async () => {
    const detail = await request(baseUrl).get('/api/matches/practice');
    const open = detail.body.openWindow;

    const [r1, r2] = await Promise.all([
      request(baseUrl)
        .post('/api/matches/practice/predictions')
        .set('Authorization', `Bearer ${fanToken}`)
        .send({ innings: open.innings, over: open.over, bucket: '0-5' }),
      request(baseUrl)
        .post('/api/matches/practice/predictions')
        .set('Authorization', `Bearer ${fanToken}`)
        .send({ innings: open.innings, over: open.over, bucket: '6-10' }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);
  });

  it('recovers match state seamlessly after server restart', async () => {
    const sim = await request(baseUrl)
      .post('/api/matches/practice/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ count: 2 });
    expect(sim.status).toBe(200);
    const seqBeforeRestart = sim.body.latestSeq;

    await app.close();
    app = await createConfiguredApp();
    await app.listen(0, '127.0.0.1');
    const addr = app.getHttpServer().address();
    const port = typeof addr === 'object' && addr ? addr.port : 3000;
    baseUrl = `http://127.0.0.1:${port}`;

    const detailAfter = await request(baseUrl).get('/api/matches/practice');
    expect(detailAfter.status).toBe(200);
    expect(detailAfter.body.match.lastSeq).toBe(seqBeforeRestart);
  });
});
