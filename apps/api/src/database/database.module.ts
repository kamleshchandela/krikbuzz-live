import { Global, Inject, Module, OnModuleDestroy } from '@nestjs/common';
import type { Pool } from 'pg';
import type { AppEnv } from '../config/env.js';
import { ENV_TOKEN } from '../common/auth.guard.js';
import { createDatabaseClient, DB_TOKEN, POOL_TOKEN } from './client.js';

@Global()
@Module({
  providers: [
    {
      provide: 'DB_CLIENT',
      inject: [ENV_TOKEN],
      useFactory: (env: AppEnv) => createDatabaseClient(env.DATABASE_URL),
    },
    {
      provide: DB_TOKEN,
      inject: ['DB_CLIENT'],
      useFactory: (client: ReturnType<typeof createDatabaseClient>) => client.db,
    },
    {
      provide: POOL_TOKEN,
      inject: ['DB_CLIENT'],
      useFactory: (client: ReturnType<typeof createDatabaseClient>) => client.pool,
    },
  ],
  exports: [DB_TOKEN, POOL_TOKEN],
})
export class DatabaseModule implements OnModuleDestroy {
  constructor(@Inject(POOL_TOKEN) private readonly pool: Pool) {}

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
