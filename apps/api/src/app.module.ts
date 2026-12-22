import { Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { AuthGuard, ENV_TOKEN } from './common/auth.guard.js';
import { HttpErrorFilter } from './common/http-exception.filter.js';
import { loadEnv, type AppEnv } from './config/env.js';
import { DatabaseModule } from './database/database.module.js';
import { AiModule } from './modules/ai/ai.module.js';
import { AskModule } from './modules/ask/ask.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { ChatModule } from './modules/chat/chat.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { MatchesModule } from './modules/matches/matches.module.js';
import { PredictionsModule } from './modules/predictions/predictions.module.js';
import { PushModule } from './modules/push/push.module.js';
import { RealtimeModule } from './modules/realtime/realtime.module.js';
import { SimulatorModule } from './modules/simulator/simulator.module.js';

@Global()
@Module({
  providers: [
    {
      provide: ENV_TOKEN,
      useFactory: () => loadEnv(),
    },
  ],
  exports: [ENV_TOKEN],
})
class EnvModule {}

@Module({
  imports: [
    EnvModule,
    DatabaseModule,
    HealthModule,
    AuthModule,
    MatchesModule,
    RealtimeModule,
    PredictionsModule,
    AiModule,
    ChatModule,
    AskModule,
    PushModule,
    SimulatorModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
    {
      provide: APP_FILTER,
      useClass: HttpErrorFilter,
    },
  ],
})
export class AppModule {
  static registerForEnv(env: AppEnv) {
    return {
      module: AppModule,
      providers: [{ provide: ENV_TOKEN, useValue: env }],
    };
  }
}
