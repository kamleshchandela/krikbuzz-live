import { Global, Module } from '@nestjs/common';
import type { AppEnv } from '../../config/env.js';
import { ENV_TOKEN } from '../../common/auth.guard.js';
import { MatchesModule } from '../matches/matches.module.js';
import { EVENT_BUS_TOKEN } from './event-bus/event-bus.interface.js';
import { MemoryEventBus } from './event-bus/memory-event-bus.js';
import { RedisEventBus } from './event-bus/redis-event-bus.js';
import { WsHubService } from './ws-hub.service.js';

@Global()
@Module({
  imports: [MatchesModule],
  providers: [
    {
      provide: EVENT_BUS_TOKEN,
      inject: [ENV_TOKEN],
      useFactory: (env: AppEnv) => {
        if (env.REDIS_URL) {
          return new RedisEventBus(env.REDIS_URL);
        }
        return new MemoryEventBus();
      },
    },
    WsHubService,
  ],
  exports: [EVENT_BUS_TOKEN, WsHubService],
})
export class RealtimeModule {}
